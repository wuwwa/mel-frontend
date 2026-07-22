# Mel - one command: install, start, watch.
#
#     irm mel-voice.fly.dev/get | iex
#
# This installs nothing on Windows itself. Mel runs inside Docker; this script only
# starts Mel, opens the studio, and attaches the live dashboard. Everything (the
# voice, the model, every word you type) stays on this machine.
#
# Source: the Mel site repo, public/get.ps1 (served as /get by nginx.conf).
# The commands here are the canonical ones from docs/INSTALL-MEL.md.
#
# KEEP THIS FILE PURE ASCII. Piped through `irm | iex`, PowerShell 5.1 decodes the
# response with the ANSI codepage: a UTF-8 em-dash arrives as bytes E2 80 94, and 0x94
# is a smart closing quote, which PowerShell honours as a string delimiter. One stray
# em-dash swallows the rest of the script ("Missing closing '}'"). Verified 2026-07-19.

function Start-Mel {
    $name  = 'iris-voice'
    # MEL_IMAGE lets the owner point this at a local build (e.g. iris-voice:latest) to test
    # the real script before the public tag is pushed. Recipients never set it.
    $image = if ($env:MEL_IMAGE) { $env:MEL_IMAGE } else { 'wuwwa/mel:latest' }
    # Did THIS script start Docker Desktop? If so, the teardown shuts it down again so its
    # WSL 2 VM does not keep several GB of RAM after Mel has stopped. If the user already had
    # Docker Desktop open, we leave it exactly as we found it.
    $startedDocker = $false

    function Line($t) { Write-Host "  $t" }
    function Note($t) { Write-Host "  $t" -ForegroundColor DarkGray }
    function Bad($t)  { Write-Host "  $t" -ForegroundColor Yellow }
    function Test-PortFree([int]$p) {
        try {
            $l = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p)
            $l.Start(); $l.Stop(); return $true
        } catch { return $false }
    }
    function Stop-DockerDesktop {
        # Only ever called when THIS script started Docker Desktop. Returns $true if it is
        # confirmed shut down. Prefer the graceful CLI shipped with Docker Desktop 4.37+;
        # it stops the engine and its WSL 2 backend cleanly, which is what frees the RAM.
        docker desktop stop *> $null
        if ($LASTEXITCODE -eq 0) { return $true }
        # Older Docker Desktop has no `docker desktop` command. Free the RAM directly by
        # terminating ONLY Docker Desktop's own WSL distro. Never `wsl --shutdown`: that would
        # also kill any other WSL distro the user is running.
        $distros = (& wsl.exe -l -q 2>$null) -replace "`0", ""
        if ($distros -match 'docker-desktop') {
            & wsl.exe --terminate docker-desktop *> $null
            if ($LASTEXITCODE -eq 0) { return $true }
        }
        return $false
    }
    function Start-Watchdog {
        # Spawns a SEPARATE, hidden process that waits for THIS installer (by PID) to end by
        # ANY means - Ctrl-C, the window's X, logoff, a crash - and then tears Mel down. It
        # exists because closing the window force-kills this script before its own teardown
        # can run, and a detached process is NOT on this console, so the close event cannot
        # reach it. On a clean dashboard exit the installer stops this watchdog first (control
        # returns to it), so the watchdog only ever fires on a hard kill. Mirrors the teardown
        # in Stop-DockerDesktop because a separate process cannot call that function.
        param([int]$parent, [string]$container, [bool]$quitDocker)
        $lines = @(
            "`$ErrorActionPreference='SilentlyContinue'"
            "Wait-Process -Id $parent"
            "docker stop $container *> `$null"
        )
        if ($quitDocker) {
            $lines += "docker desktop stop *> `$null"
            $lines += "if (`$LASTEXITCODE -ne 0) { `$d=(& wsl.exe -l -q 2>`$null) -replace [char]0,''; if (`$d -match 'docker-desktop') { & wsl.exe --terminate docker-desktop *> `$null } }"
        }
        # -EncodedCommand (base64 UTF-16) sidesteps all quoting; the source here stays ASCII.
        $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes(($lines -join "`n")))
        try { return Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList @('-NoProfile', '-NonInteractive', '-EncodedCommand', $enc) } catch { return $null }
    }

    Write-Host ""
    Write-Host "  Mel installer" -ForegroundColor White
    Note "On-device voice engine. Runs locally in Docker; no data leaves this machine."
    Write-Host ""

    # ---- Docker installed? ----
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Bad "Docker Desktop is not installed."
        Note "Mel runs as a Docker container and requires Docker Desktop (free):"
        Note "https://www.docker.com/products/docker-desktop/"
        Note "Install it, open it once, then run this command again."
        return
    }

    # ---- engine running? (start Docker Desktop for them if it isn't) ----
    docker info *> $null
    if ($LASTEXITCODE -ne 0) {
        $dd = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
        if (Test-Path $dd) {
            Line "Starting Docker Desktop..."
            Start-Process $dd | Out-Null
            $startedDocker = $true
            foreach ($i in 1..60) {
                Start-Sleep -Seconds 4
                docker info *> $null
                if ($LASTEXITCODE -eq 0) { break }
            }
        }
        docker info *> $null
        if ($LASTEXITCODE -ne 0) {
            Bad "The Docker Engine is not running."
            Note "Open Docker Desktop, wait for it to finish starting, then run this command again."
            return
        }
    }

    # ---- already here? reuse the container (a voice you uploaded lives in it) ----
    $existing = docker ps -a --filter "name=^/$name$" --format '{{.Names}}' 2>$null
    if ($existing -eq $name) {
        Line "Found an existing Mel container. Starting it."
        docker start $name *> $null
        if ($LASTEXITCODE -ne 0) {
            Bad "Error: the existing container failed to start."
            Note "This is usually a GPU or driver issue. Update the NVIDIA driver and try again."
            Note "For support, include the output of: docker logs $name"
            return
        }
        $mapped = docker port $name 8080 2>$null | Select-Object -First 1
        $port = if ($mapped -match ':(\d+)\s*$') { [int]$Matches[1] } else { 8080 }
    }
    else {
        $port = 8080, 8081, 8082, 8083 | Where-Object { Test-PortFree $_ } | Select-Object -First 1
        if (-not $port) {
            Bad "Ports 8080-8083 are all in use. Free one and run this command again."
            return
        }

        # ---- NVIDIA present? Ask BEFORE the download, not after. ----
        # get.sh refuses a Mac in one second because the lesson there was that finding out
        # afterwards costs a 12 GB download and an error about drivers that do not exist.
        # The same lesson applies to the Windows machine with a Radeon or an Intel iGPU, and
        # this is the script most recipients run. The GPU explanation existed only inside the
        # `docker run` failure branch, which is reachable only after the pull.
        #
        # Refuse ONLY on a confident negative: we enumerated the display adapters and not one
        # of them is NVIDIA. If WMI is unavailable, or returns nothing, or throws - a locked
        # down box, an odd VM, GPU passthrough - say nothing and carry on. A false refusal
        # here is worse than a late error, because it turns a working machine away.
        try {
            $gpus = @(Get-CimInstance Win32_VideoController -ErrorAction Stop |
                      Select-Object -ExpandProperty Name)
            if ($gpus.Count -gt 0 -and -not ($gpus -match 'NVIDIA')) {
                if ($env:MEL_SKIP_GPU_CHECK) {
                    Bad "No NVIDIA GPU detected; continuing anyway (MEL_SKIP_GPU_CHECK is set)."
                    Note "Detected: $($gpus -join ', ')"
                    Write-Host ""
                } else {
                    Bad "No NVIDIA GPU detected. Mel requires one and cannot continue."
                    Note "Detected: $($gpus -join ', ')"
                    Note "Requirements: an NVIDIA GPU with about 12 GB of VRAM. AMD and Intel GPUs"
                    Note "are not supported, and there is no CPU fallback - stopping now avoids a"
                    Note "12 GB download that cannot run."
                    Note "If this detection is wrong (an eGPU, or passthrough WMI cannot see), set"
                    Note "MEL_SKIP_GPU_CHECK=1 and run this command again."
                    return
                }
            }
        } catch { }

        docker image inspect $image *> $null
        if ($LASTEXITCODE -ne 0) {
            # Advisory, never a block. Docker Desktop keeps its images in a WSL 2 virtual
            # disk, which grows on whichever drive it was put on - usually but not always
            # the system drive, so this is a good guess and not a fact. Warning on a guess
            # beats refusing a machine that has the room; it also beats the alternative,
            # which is finding out 11 GB into a 12 GB download.
            try {
                $sys  = ($env:SystemDrive).TrimEnd(':')
                $free = [math]::Floor((Get-PSDrive $sys -ErrorAction Stop).Free / 1GB)
                if ($free -lt 35) {
                    Bad "Low disk space: $free GB free on $($env:SystemDrive); the install needs about 35 GB."
                    Note "Free up space first, or the download may fail partway through."
                    Write-Host ""
                }
            } catch { }
            Line "Pulling $image (about 12 GB download, about 31 GB on disk)."
            Note "This may take a while. An interrupted download resumes on the next run."
            Write-Host ""
            docker pull $image
            if ($LASTEXITCODE -ne 0) {
                Write-Host ""
                Bad "Error: image pull failed."
                Note "'not found': the image name has changed or is not yet public. Ask the"
                Note "person who sent you Mel for the current image name."
                Note "Out of disk space: free some and run this command again - completed layers are kept."
                Note "Anything else is usually a network issue. Run this command again to resume."
                return
            }
            Write-Host ""
        }

        Line "Starting container."
        # Keep what docker said. This used to be `*> $null`, which threw the one useful
        # sentence away and then printed the graphics-card explanation for every failure
        # including a port collision.
        $runErr = docker run -d --gpus all -p "127.0.0.1:${port}:8080" --restart unless-stopped --name $name $image 2>&1
        if ($LASTEXITCODE -ne 0) {
            # A `docker run -d` that fails AFTER creating the container leaves it in Created
            # state holding the name. Without this, the next run matches the reuse branch
            # above, fails to start it for the same reason, and reports "That existing Mel
            # wouldn't start - usually the graphics card" forever, with no way out through
            # the installer. Clean up so a re-run is a fresh attempt.
            docker rm -f $name *> $null

            $txt = ($runErr | Out-String)
            if ($txt -match 'already allocated|address already in use') {
                Bad "Port $port was claimed by another process during startup. Run this command again."
            } else {
                Bad "Error: the container failed to start. Docker reported:"
                Write-Host ""
                ($txt -split "`n" | Where-Object { $_.Trim() } | Select-Object -First 4) |
                    ForEach-Object { Write-Host "      $($_.Trim())" }
                Write-Host ""
                Note "This is usually a GPU issue. Requirements: an NVIDIA GPU with about 12 GB"
                Note "of VRAM, a current NVIDIA driver, and Docker Desktop on the WSL 2 backend."
                Note "AMD and Intel GPUs are not supported; there is no CPU fallback."
            }
            return
        }
    }

    # ---- wait for the page, then hand it over ----
    # Poll 127.0.0.1, NOT localhost: Windows resolves localhost to ::1 first, Docker publishes
    # on IPv4 only, and Invoke-RestMethod does not fall back the way a browser does - it just
    # times out, forever. (Verified 2026-07-19; the browser URL below stays "localhost", which
    # browsers resolve correctly.)
    $url = "http://localhost:$port/studio"

    # Which dashboard can this console actually draw? The full one uses block gauges and
    # 24-bit colour; a legacy conhost renders those as mojibake. THIS is the only place that
    # can tell: `iris top` runs inside the container, where stdout is always UTF-8 no matter
    # what the host console is, so it cannot detect a legacy shell by itself. Windows
    # Terminal, VS Code and ConEmu all announce themselves; anything else gets the simpler
    # read-only monitor, which is plain text and always renders. Override with
    # IRIS_TUI=full or IRIS_TUI=simple.
    #
    # Worked out HERE, before anything is said about the dashboard, because the two rungs do
    # not have the same keys. This used to sit below the messages and the script promised
    # "Tab switches panes" to a console that was about to get a monitor with one key.
    $tui = @()
    if (-not ($env:WT_SESSION -or $env:TERM_PROGRAM -or $env:ConEmuANSI -or $env:IRIS_TUI)) {
        $tui = @('-e', 'IRIS_TUI=simple')
    }
    if ($env:IRIS_TUI) { $tui = @('-e', "IRIS_TUI=$($env:IRIS_TUI)") }
    $simple = $tui -contains 'IRIS_TUI=simple'
    # Whatever we pass now must also be in every command we print later, or the recipient
    # reopens the dashboard with the flag missing and gets the mojibake this just avoided.
    # $tui is either empty or the pair @('-e', 'IRIS_TUI=<value>'); preserve whatever value
    # it holds (simple OR full OR a user override), not just 'simple'.
    $topCmd = if ($tui.Count -eq 2) { "docker exec -it -e $($tui[1]) $name iris top" }
              else { "docker exec -it $name iris top" }

    if ($port -ne 8080) {
        # Any port works as of image f65c602: the studio bundle is built same-origin, so it
        # calls whatever host and port served it. It used to hardcode localhost:8080 whatever
        # port it ran on, which meant a cross-origin fetch, a CORS block, and a console stuck
        # silently in "engine off - takes are simulated". An OLDER image on a non-8080 port
        # still behaves that way; docker pull fixes it.
        Write-Host ""
        Line "Port 8080 is in use; Mel is on port $port instead. Use the address shown below."
        Write-Host ""
    }

    Line "Waiting for the service to become ready (typically about 30 seconds)."
    $up = $false
    foreach ($i in 1..90) {
        try {
            $h = Invoke-RestMethod "http://127.0.0.1:$port/api/v1/health" -TimeoutSec 2
            if ($h.ok) { $up = $true; break }
        } catch { }
        Start-Sleep -Seconds 2
    }
    if (-not $up) {
        # Slow to answer is NOT a failure to install: the container is running and will come
        # up. This `return` used to skip the closing block below -- the one whose comment says
        # it is always printed -- so the person whose machine was merely slow was left with no
        # dashboard command and no stop command. get.sh had the same bug and was fixed;
        # this one was missed, and a parity claim was made without checking it.
        Bad "The service is taking longer than expected. Startup continues in the background."
        Note "Follow progress with:  docker logs -f $name"
        Note "Then open $url - it works once the service responds."
        Write-Host ""
        Note "Dashboard:  $topCmd"
        Note "Stop:       docker stop $name"
        Write-Host ""
        return
    }

    # Which edition did we just pull? The script cannot tell, but the server can: health
    # reports `voice_installed`, which is false on the byo build, where no voice ships and
    # nothing speaks until the recipient installs one. An older image predating the field
    # leaves it absent - treat that as a normal install and say nothing.
    $noVoice = ($h.PSObject.Properties.Name -contains 'voice_installed') -and (-not $h.voice_installed)


    Write-Host ""
    Line "Mel is running: $url"
    Start-Process $url | Out-Null
    if ($noVoice) {
        Bad "No voice model is installed. This build ships without one; nothing will play"
        Bad "until a voice is added."
        # Detailed how-to only on the attach path; the piped/no-TTY closing block carries it
        # once, and printing both would duplicate the same lines on one screen.
        if (-not [Console]::IsInputRedirected) {
            Note "Add one on the page that just opened: it takes a 3 to 40 second recording of"
            Note "one speaker plus a transcript of what was said. You can record it in the browser."
        }
    } else {
        Note "The voice model warms up on first run. Progress is shown in the dashboard below."
    }
    # Only the full dashboard has panes. The simple rung is the original read-only monitor:
    # one screen, one key. Saying "Tab switches panes" to that console was a promise the
    # next screen breaks.
    if (-not $simple) {
        Note "The dashboard lists every take generated on this machine. Tab switches panes."
    } else {
        Note "This console uses the simplified read-only dashboard (Ctrl-C to exit)."
    }
    if (-not [Console]::IsInputRedirected) {
        if ($startedDocker) {
            Note "Closing this window or pressing Ctrl-C stops Mel and shuts Docker Desktop down again."
        } else {
            Note "Closing this window or pressing Ctrl-C stops Mel. Docker Desktop stays running."
        }
    }
    Write-Host ""

    # The simpler monitor is read-only: it has no voice pane, so a recipient sent there
    # cannot install a voice from the dashboard at all. The command below works on every
    # console. `docker cp` first because nothing inside the container can see Downloads.
    if ($noVoice -and $simple -and -not [Console]::IsInputRedirected) {
        Note "The simplified dashboard has no voice pane. Add the voice on the page above"
        Note "before closing the dashboard, or after restarting Mel run these two commands"
        Note "with the path to your recording:"
        Note ('  docker cp C:\Users\you\Downloads\clip.wav ' + $name + ':/app/clip.wav')
        Note ('  docker exec -it ' + $name + ' iris voice add /app/clip.wav --text "transcript of the clip"')
        Write-Host ""
    }

    # Only attach when there's a real terminal. Piped or automated ("| iex" from a script,
    # CI, a scheduled run), `docker exec -it` errors with a raw TTY complaint - so check first
    # and just tell them the command instead.
    #
    # The dashboard is the session (owner, 2026-07-21): closing it stops the container, so
    # no GPU or RAM stays claimed by a server nobody is watching. This applies ONLY to the
    # dashboard this script attached - the timeout path and the piped path never attach, so
    # they leave the container running and say so.
    $attached = $false
    if (-not [Console]::IsInputRedirected) {
        # Safety net for a window close: if the X force-kills this script mid-dashboard, this
        # detached helper still tears Mel down. If the dashboard exits normally, control
        # returns below, we stop the watchdog, and we handle teardown here instead.
        $watchdog = Start-Watchdog $PID $name $startedDocker
        docker exec -it @tui $name iris top
        $exit = $LASTEXITCODE
        # Control came back, so WE own the teardown from here - retire the watchdog.
        if ($watchdog) { Stop-Process -Id $watchdog.Id -ErrorAction SilentlyContinue }
        # Did a dashboard session actually happen? Only if docker could run it (125/126/127
        # are docker-level "could not exec" failures - bad image, missing command, no such
        # container) AND the container is still up. On an instant failure nothing was shown,
        # so we must NOT claim a session and must NOT tear down what the user was just told
        # is live at $url with the studio page open in their browser.
        $running = (docker inspect -f '{{.State.Running}}' $name 2>$null) -eq 'true'
        $attached = $running -and ($exit -notin 125, 126, 127)
    }

    # ALWAYS printed, and printed last. `iris top` takes the alternate screen buffer a second
    # or two after the lines above appear, and hands it back on exit - so everything said
    # before it is erased from a first-time reader who was still partway through it. On the
    # legacy-console path that erased the ONLY two commands that make this copy speak. These
    # lines land on the normal screen once the dashboard closes, and stay there.
    Write-Host ""
    if ($attached) {
        Line "Dashboard closed. Stopping Mel."
        docker stop $name *> $null
        if ($LASTEXITCODE -ne 0) {
            Bad "Could not stop Mel automatically. Stop it with:  docker stop $name"
        } else {
            Line "Mel is stopped."
        }
        # Stopping the container frees its RAM inside the WSL 2 VM, but Docker Desktop's VM
        # keeps its own baseline until Docker Desktop itself stops - that is the memory people
        # see lingering. If THIS script started Docker Desktop, shut it down so the machine
        # returns to where it was before Mel ran. If the user already had it open, leave it:
        # it may be running their other work.
        if ($startedDocker) {
            Line "Shutting down Docker Desktop (this script started it)."
            if (Stop-DockerDesktop) {
                Line "Docker Desktop is stopped. Its memory is released."
            } else {
                Note "Docker Desktop is still running. To free its memory, right-click the Docker"
                Note "Desktop icon in the system tray and choose Quit Docker Desktop."
            }
        } else {
            Note "Docker Desktop was already running, so it is left as it was. Quit it from the"
            Note "system tray if you want its memory back."
        }
        if ($noVoice) {
            Bad "No voice model is installed yet; nothing will play until one is added."
        }
        Note "Start again:  irm mel-voice.fly.dev/get | iex"
        Note "              (or: docker start $name  then open $url)"
        if ($noVoice) {
            Note "Then add the voice on that page, or with:"
            Note ('  docker cp C:\Users\you\Downloads\clip.wav ' + $name + ':/app/clip.wav')
            Note ('  docker exec -it ' + $name + ' iris voice add /app/clip.wav --text "transcript of the clip"')
        }
    } else {
        Line "Mel is running: $url"
        if ($noVoice) {
            Bad "No voice model is installed; nothing will play until one is added. Add it on"
            Bad "that page, or with:"
            Note ('  docker cp C:\Users\you\Downloads\clip.wav ' + $name + ':/app/clip.wav')
            Note ('  docker exec -it ' + $name + ' iris voice add /app/clip.wav --text "transcript of the clip"')
        }
        Note "Dashboard:  $topCmd"
        Note "Stop:       docker stop $name"
    }
    Write-Host ""
}

Start-Mel
