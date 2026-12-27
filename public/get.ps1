# Mel installer. Starts the Mel voice engine in Docker, opens the studio, attaches the
# live dashboard.
#
#     irm https://melspeech.com/get | iex
#
# This installs nothing into Windows. Mel runs as a container and its image lives in
# Docker's own virtual disk. It needs no admin rights, and no data leaves this machine.
#
# Options (environment variables - `irm | iex` cannot take arguments):
#   MEL_YES=1             skip the confirmation before the download
#   MEL_KEEP_RUNNING=1    leave the container live when the dashboard closes
#   MEL_SKIP_GPU_CHECK=1  ignore every GPU verdict (eGPU, passthrough, misreported card)
#   MEL_IMAGE=<ref>       use a specific image (a tag, or name@sha256:<digest>)
#   IRIS_TUI=full|simple  force a dashboard rung; do not test the console
#
# A flag is on only for 1, true or yes. Any other value, 0 included, is off.
#
# Exit codes, in $LASTEXITCODE (and the process exit code for redirected input):
#   0 live           2 prerequisite absent    3 unsupported hardware   4 declined
#   5 download failed  6 start failed         7 not ready
#
# Facts go to stdout; warnings and errors go to stderr.
#
# ASCII ONLY. Through `irm | iex`, PowerShell 5.1 decodes with the ANSI codepage: a UTF-8
# em-dash arrives as E2 80 94. Then 0x94 is a quote that ends the string, and it swallows
# the rest of the file.
#
# Design notes, and the incident behind each check: Iris/docs/INSTALLER-NOTES.md

function Start-Mel {
    # ---- configuration -----------------------------------------------------------------
    $version        = '2026-07-25'
    $name           = 'iris-voice'                 # container name
    # A release pins a digest here: 'wuwwa/mel@sha256:<digest>'
    $image          = if ($env:MEL_IMAGE) { $env:MEL_IMAGE } else { 'wuwwa/mel:latest' }
    $ports          = 8080, 8081, 8082, 8083       # first free one wins
    $downloadGb     = 12                           # compressed transfer
    $unpackedGb     = 31                           # on disk after the pull
    $diskRequiredGb = 35                           # unpacked, plus room to run
    $vramMinMib     = 10240                        # refuse below this
    $vramWarnMib    = 12000                        # warn below this; not 12288, because a
                                                   #   real 12 GB card reports about 12282
    $driverMin      = '551.61'                     # CUDA 12.4 minimum on Windows
    $ramMinGb       = 16                           # warn below this
    $readyTimeoutS  = 600                          # a cold first boot is not a failure
    $probeImage     = 'busybox:latest'             # 4 MB, used to test GPU access
    $installCmd     = 'irm https://melspeech.com/get | iex'
    # ------------------------------------------------------------------------------------

    # 1, true or yes turns a flag on. [bool]'0' is $true, so MEL_YES=0 was a yes before.
    function Test-On($v) { "$v".Trim().ToLower() -in '1', 'true', 'yes' }
    $keep      = Test-On $env:MEL_KEEP_RUNNING
    $skipGpu   = Test-On $env:MEL_SKIP_GPU_CHECK
    $yes       = Test-On $env:MEL_YES
    $piped     = [Console]::IsInputRedirected
    $startedDocker = $false                        # did THIS run start Docker Desktop
    $created       = $false                        # did THIS run create the container

    function Say($t)      { Write-Host $t }
    function Kv($k, $v)   { Write-Host ("{0,-12} {1}" -f $k, $v) }
    function Warn($t)     { [Console]::Error.WriteLine("Warning: $t") }
    function Err($t)      { [Console]::Error.WriteLine("Error: $t") }
    function Detail($k, $v) { [Console]::Error.WriteLine(("  {0,-10} {1}" -f $k, $v)) }
    # Report the outcome. `exit` would close an interactive window and take the error text
    # with it, so interactive runs set $LASTEXITCODE and return instead.
    function Fail([int]$code) {
        $global:LASTEXITCODE = $code
        if ($piped) { exit $code }
    }
    function Tick($label, [int]$sec, $suffix) {
        Write-Host ("`r" + ("{0}... {1}s{2}" -f $label, $sec, $suffix).PadRight(78)) -NoNewline
    }
    function TickEnd { Write-Host ("`r" + (' ' * 78) + "`r") -NoNewline }

    function Test-PortFree([int]$p) {
        try {
            $l = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p)
            $l.Start(); $l.Stop(); return $true
        } catch { return $false }
    }

    # Every container this run creates carries this label. A container that was here before
    # this run never carries it, and it can hold your voice, so no cleanup ever touches it.
    # A label filter, not an inspect template: PowerShell 5.1 removes the double quotes that
    # `{{index .Config.Labels "..."}}` needs when it starts docker.
    $label = "mel.install=$PID-$([DateTime]::UtcNow.Ticks)"
    function Remove-Ours {
        $id = docker ps -a -q --filter "name=^/$name$" --filter "label=$label" 2>$null
        if ("$id".Trim()) { docker rm -f $name *> $null }
    }

    # Reuse the container that is already here: an installed voice lives inside it. Returns
    # the port, or $null after it reports the failure.
    function Start-Existing {
        Say "The installer starts the container $name."
        docker start $name *> $null
        if ($LASTEXITCODE -ne 0) {
            Err "container $name exists but failed to start."
            Detail 'Common'  'an out-of-date NVIDIA driver'
            Detail 'Inspect' "docker logs $name"
            return $null
        }
        $mapped = docker port $name 8080 2>$null | Select-Object -First 1
        if ($mapped -match ':(\d+)\s*$') { return [int]$Matches[1] }
        return 8080
    }

    function Get-GpuFacts {
        # nvidia-smi ships with the driver and is the only source for VRAM and driver version.
        # Win32_VideoController knows names only (its AdapterRAM caps at 4 GB), but it is the
        # one route to a confident "no NVIDIA here". `nvidia` stays $null when unknown,
        # because the installer must never refuse a machine it cannot read.
        $f = @{ nvidia = $null; name = $null; vram = $null; driver = $null; adapters = @() }
        try {
            $rows = & nvidia-smi --query-gpu=name,memory.total,driver_version `
                        --format=csv,noheader,nounits 2>$null
            if ($LASTEXITCODE -eq 0 -and $rows) {
                $best = $null
                foreach ($row in @($rows)) {
                    $c = "$row" -split '\s*,\s*'
                    if ($c.Count -lt 3) { continue }
                    $mib = 0
                    if (-not [int]::TryParse(($c[1] -replace '[^\d]', ''), [ref]$mib)) { continue }
                    # Largest card wins: that is the one `--gpus all` hands the container.
                    if ($mib -gt 0 -and (-not $best -or $mib -gt $best.vram)) {
                        $best = @{ name = $c[0].Trim(); vram = $mib; driver = $c[2].Trim() }
                    }
                }
                if ($best) {
                    $f.nvidia = $true
                    $f.name = $best.name; $f.vram = $best.vram; $f.driver = $best.driver
                    return $f
                }
            }
        } catch { }
        try {
            $f.adapters = @(Get-CimInstance Win32_VideoController -ErrorAction Stop |
                            Select-Object -ExpandProperty Name)
            if ($f.adapters.Count -gt 0) {
                $nv = @($f.adapters -match 'NVIDIA')
                if ($nv.Count -gt 0) { $f.nvidia = $true; $f.name = $nv[0] }
                else { $f.nvidia = $false }
            }
        } catch { }
        return $f
    }

    function Get-DockerDisk {
        # Docker Desktop keeps every image inside one WSL 2 virtual disk. That file name is
        # the only honest answer to "where does the installer put this", and its drive - not
        # always C: - holds the free space that matters. 4.30+ layout first, then the older.
        $c = @(
            (Join-Path $env:LOCALAPPDATA 'Docker\wsl\disk\docker_data.vhdx'),
            (Join-Path $env:LOCALAPPDATA 'Docker\wsl\data\ext4.vhdx')
        )
        try {
            # Docker Desktop writes this key only when you move the disk image. If the key
            # is absent, the paths above are correct.
            $s = Join-Path $env:APPDATA 'Docker\settings-store.json'
            if (Test-Path $s) {
                $j = Get-Content $s -Raw -ErrorAction Stop | ConvertFrom-Json
                foreach ($k in 'DataFolder', 'dataFolder') {
                    if ($j.$k) {
                        $c = @((Join-Path $j.$k 'wsl\disk\docker_data.vhdx'),
                               (Join-Path $j.$k 'wsl\data\ext4.vhdx'),
                               (Join-Path $j.$k 'docker_data.vhdx')) + $c
                    }
                }
            }
        } catch { }
        foreach ($p in $c) { if (Test-Path $p) { return $p } }
        # Not created yet: return where it will be, but only if its parent exists, so we never
        # print a path from some other Docker layout.
        foreach ($p in $c) { if (Test-Path (Split-Path $p)) { return $p } }
        return $null
    }

    function Get-FreeGb($path) {
        # DriveInfo first: Get-PSDrive computes Free through CIM, so a box with broken WMI
        # returns $null, and $null/1GB printed as "0 GB free" on a disk with 200 GB spare.
        # Unreadable must stay unknown.
        try {
            if ($path) { $q = Split-Path $path -Qualifier } else { $q = $env:SystemDrive }
            if (-not $q) { return $null }
            $free = $null
            try { $free = (New-Object System.IO.DriveInfo($q + '\')).AvailableFreeSpace } catch { }
            if (-not $free) {
                try { $free = (Get-PSDrive ($q.TrimEnd(':')) -ErrorAction Stop).Free } catch { }
            }
            if (-not $free) { return $null }
            return @{ drive = $q; gb = [math]::Floor($free / 1GB) }
        } catch { return $null }
    }

    function Test-GpuAccess {
        # The common failure is not the absence of a GPU. It is that Docker cannot reach
        # one. This test takes the same `--gpus all` path as the real image, for 4 MB instead
        # of 12 GB. Only a confident runtime error stops the installer; no network, or a
        # message it does not know, is inconclusive and says nothing.
        docker image inspect $probeImage *> $null
        $had = ($LASTEXITCODE -eq 0)
        $out = docker run --rm --gpus all $probeImage true 2>&1
        $rc  = $LASTEXITCODE
        if (-not $had) { docker image rm $probeImage *> $null }
        if ($rc -eq 0) { return @{ ok = $true; text = '' } }
        $txt = ($out | Out-String)
        if ($txt -match 'could not select device driver|nvidia-container-cli|unknown or invalid runtime|nvidia-container-runtime') {
            return @{ ok = $false; text = $txt }
        }
        return @{ ok = $null; text = $txt }
    }

    function Confirm-Continue([string]$prompt = 'Continue? [Y/n] ', [bool]$default = $true) {   # ste-ignore:P1
        # Enter gives the default. One re-ask, then treat an unrecognised answer as a decline.
        foreach ($i in 1..2) {
            Write-Host $prompt -NoNewline
            $a = "$(Read-Host)".Trim().ToLower()
            if ($a -eq '')                   { return $default }
            if ($a -eq 'y' -or $a -eq 'yes') { return $true }
            if ($a -eq 'n' -or $a -eq 'no')  { return $false }
        }
        return $false
    }

    # The image is here from an earlier run. Pull the tag again: if the registry has a newer
    # image, docker downloads it now, and the tag moves to it. A pinned digest never changes,
    # so the installer does not look.
    # One table, so that the functions below can change it: a child function that sets
    # $pulled only changes its own copy.
    $upd = @{ pulled = $false; backup = $null; clip = 'C:\path\to\clip.wav' }
    function Update-Image {
        if ($image -match '@sha256:') { return $false }
        Say "The installer looks for a newer $image. If one exists, it downloads now (up to $downloadGb GB)."
        docker pull -q $image *> $null
        if ($LASTEXITCODE -ne 0) {
            Warn 'the installer cannot look for a newer image (no network?). It uses the current image.'
            return $false
        }
        $upd.pulled = $true
        return $true
    }

    # The container is here, and its image can be older than the tag. Ask before a new
    # container replaces it: your voice lives inside the container, not in the image.
    # Returns $true after it removes the old container.
    function Request-Replace {
        if (-not (Update-Image)) { return $false }
        $newId = "$(docker image inspect -f '{{.Id}}' $image 2>$null)".Trim()
        $curId = "$(docker inspect -f '{{.Image}}' $name 2>$null)".Trim()
        if (-not $newId -or -not $curId -or $newId -eq $curId) { return $false }
        Say "A newer image is available. The container $name uses an older image."
        Warn 'a new container does not have the voice that you added to this container.'
        Detail 'Keep'   'your voice clip and its transcript, to add the voice again'
        Detail 'Backup' 'if you replace the container, the installer copies the clip to your home folder first'
        if ($yes) {
            Say 'You set MEL_YES, so the installer keeps the current container.'
            return $false
        }
        if ($piped) {
            Say 'The installer has no console for a question. It keeps the current container.'
            return $false
        }
        if (-not (Confirm-Continue 'Replace the container with one from the new image? [y/N] ' $false)) {   # ste-ignore:P1
            Say 'The installer keeps the current container. Run this command again to replace it.'
            return $false
        }
        # A clip that you uploaded is at /app/references/custom_voice.wav. If docker cannot
        # find the file, you added no clip. Any other failure stops the replacement: the clip
        # can be there.
        $bk = Join-Path $HOME ('mel-voice-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
        $cpErr = docker cp "${name}:/app/references/custom_voice.wav" "$bk.wav" 2>&1
        if ($LASTEXITCODE -eq 0) {
            docker cp "${name}:/app/references/custom_voice.txt" "$bk.txt" *> $null
            Say "The installer copied your voice clip to $bk.wav (transcript: $bk.txt)."
            $upd.backup = $bk
            $upd.clip = "$bk.wav"
        } elseif (($cpErr | Out-String) -notmatch 'Could not find|No such file|No such container:path') {
            Err 'the installer cannot copy your voice clip out of the container.'
            $first = ("$($cpErr | Out-String)" -split "`n" | Where-Object { $_.Trim() } | Select-Object -First 1)
            if ($first) { Detail 'Docker' $first.Trim() }
            Detail 'Result' 'the installer keeps the current container'
            return $false
        }
        Say "The installer removes the container $name."
        docker rm -f $name *> $null
        if ($LASTEXITCODE -ne 0) {
            Err "the installer cannot remove the container $name."
            Detail 'Result' 'the installer keeps the current container'
            return $false
        }
        return $true
    }

    function Stop-DockerDesktop {
        # The installer calls this only when THIS run started Docker Desktop. It stops the
        # engine and its WSL 2 backend, which is what frees the RAM. Never `wsl --shutdown`:
        # that stops the other distros too.
        docker desktop stop *> $null
        if ($LASTEXITCODE -eq 0) { return $true }
        $distros = (& wsl.exe -l -q 2>$null) -replace "`0", ""
        if ($distros -match 'docker-desktop') {
            & wsl.exe --terminate docker-desktop *> $null
            if ($LASTEXITCODE -eq 0) { return $true }
        }
        return $false
    }

    function Start-Watchdog {
        # When you close the window, Windows kills this script before its own teardown can
        # run, and a detached process is not on this console, so the close event cannot reach
        # it. This helper waits on our PID. If this script ends in any way, the helper stops
        # Mel. The installer retires the helper on a clean exit.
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
        # -EncodedCommand (base64 UTF-16) avoids every quote problem; this source stays ASCII.
        $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes(($lines -join "`n")))
        try {
            return Start-Process powershell -PassThru -WindowStyle Hidden `
                     -ArgumentList @('-NoProfile', '-NonInteractive', '-EncodedCommand', $enc)
        } catch { return $null }
    }

    Say ''
    Say "Mel installer $version"
    Say 'On-device voice engine. Runs in Docker; no data leaves this machine.'
    Say ''

    # ---- prerequisites -----------------------------------------------------------------
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Err 'this machine does not have Docker Desktop.'
        Detail 'Needs'    'Docker Desktop (free): https://www.docker.com/products/docker-desktop/'
        Detail 'Action'   'install it, start it once, then re-run this command'
        Fail 2; return
    }

    docker info *> $null
    if ($LASTEXITCODE -ne 0) {
        $dd = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
        if (Test-Path $dd) {
            Start-Process $dd | Out-Null
            $startedDocker = $true
            foreach ($i in 1..60) {
                Start-Sleep -Seconds 4
                docker info *> $null
                if ($LASTEXITCODE -eq 0) { break }
                $suffix = ''
                if ($i -ge 8) { $suffix = ' (it starts its Linux VM; that is slowest after a reboot)' }
                Tick 'Docker Desktop starts' ($i * 4) $suffix
            }
            TickEnd
        }
        docker info *> $null
        if ($LASTEXITCODE -ne 0) {
            Err 'the Docker engine is not active.'
            Detail 'Action' 'start Docker Desktop, wait for it to finish, then re-run this command'
            Fail 2; return
        }
        if ($startedDocker) { Say 'Docker Desktop started.' }
    }

    # `--gpus all` cannot work in Windows-containers mode, and Docker's own error names
    # neither the mode nor the fix.
    $osType = docker info --format '{{.OSType}}' 2>$null
    if ($LASTEXITCODE -eq 0 -and "$osType".Trim() -eq 'windows') {
        Err 'Docker Desktop is in Windows-containers mode; Mel is a Linux container.'
        Detail 'Action' 'right-click the Docker tray icon, choose "Switch to Linux containers..."'
        Fail 2; return
    }

    $disk = Get-DockerDisk

    # ---- the container is already here: reuse it, because your voice lives inside -------
    $existing = docker ps -a --filter "name=^/$name$" --format '{{.Names}}' 2>$null
    if ($existing -eq $name) {
        docker image inspect $image *> $null
        if ($LASTEXITCODE -eq 0 -and (Request-Replace)) { $existing = $null }
    }
    if ($existing -eq $name) {
        $port = Start-Existing
        if (-not $port) { Fail 6; return }
    }
    else {
        # The first free port shows in the summary. Docker has the last word: the start
        # below moves to the next candidate if another container holds this one.
        $candidates = @($ports | Where-Object { Test-PortFree $_ })
        $port = $candidates | Select-Object -First 1
        if (-not $port) {
            Err "ports $($ports[0])-$($ports[-1]) are all in use."
            Detail 'Action' 'free one, then re-run this command'
            Fail 6; return
        }

        # ---- hardware, before the download rather than after -------------------------
        # Refuse only on a confident negative: a positive "no NVIDIA adapter", or a VRAM
        # figure we actually read that cannot hold the model. Unreadable carries on.
        $gpu  = Get-GpuFacts
        $stop = $null
        if ($gpu.nvidia -eq $false) {
            $stop = 'this machine has no NVIDIA GPU.'
        } elseif ($gpu.vram -and $gpu.vram -lt $vramMinMib) {
            $stop = "GPU memory $($gpu.vram) MiB is below the $vramMinMib MiB minimum."
        }
        if ($stop) {
            if ($skipGpu) {
                Warn ($stop + ' You set MEL_SKIP_GPU_CHECK, so the installer continues.')
            } else {
                Err $stop
                if ($gpu.name)                   { Detail 'Detected' $gpu.name }
                elseif ($gpu.adapters.Count -gt 0) { Detail 'Detected' ($gpu.adapters -join ', ') }
                Detail 'Needs'    'NVIDIA GPU with 12 GB VRAM; no AMD, Intel or CPU fallback'
                Detail 'Override' '$env:MEL_SKIP_GPU_CHECK=1'
                Fail 3; return
            }
        }
        else {
            if ($gpu.vram -and $gpu.vram -lt $vramWarnMib) {
                Warn "GPU memory $($gpu.vram) MiB, below the $vramWarnMib MiB recommended."
            }
            if ($gpu.driver) {
                try {
                    if ([version]$gpu.driver -lt [version]$driverMin) {
                        Warn "NVIDIA driver $($gpu.driver), below the $driverMin that CUDA 12.4 needs."
                    }
                } catch { }
            }
        }
        try {
            $ramGb = [math]::Round((Get-CimInstance Win32_ComputerSystem -ErrorAction Stop).TotalPhysicalMemory / 1GB)
            if ($ramGb -gt 0 -and $ramGb -lt $ramMinGb) {
                Warn "System RAM $ramGb GB, below the $ramMinGb GB recommended."
            }
        } catch { }

        docker image inspect $image *> $null
        if ($LASTEXITCODE -ne 0) {
            if (-not $skipGpu) {
                Say 'The installer tests GPU access with a 4 MB image.'
                $access = Test-GpuAccess
                if ($access.ok -eq $false) {
                    Err 'Docker cannot access the GPU.'
                    $first = ("$($access.text)" -split "`n" | Where-Object { $_.Trim() } |
                              Select-Object -First 1)
                    if ($first) { Detail 'Docker' $first.Trim() }
                    Detail 'Needs'    'NVIDIA driver, and Docker Desktop on the WSL 2 backend'
                    Detail 'Action'   'Docker Desktop > Settings > General > Use the WSL 2 based engine'
                    Detail 'Override' '$env:MEL_SKIP_GPU_CHECK=1'
                    Fail 3; return
                }
            }

            # ---- what it costs, where it goes, how to undo it -------------------------
            $free = Get-FreeGb $disk
            Say ''
            Kv 'Image'    $image
            Kv 'Download' "$downloadGb GB ($unpackedGb GB unpacked)"
            if ($disk) { Kv 'Location' $disk }
            else       { Kv 'Location' 'Docker Desktop virtual disk (Settings > Resources > Advanced)' }
            if ($free) {
                Kv 'Disk free' "$($free.gb) GB on $($free.drive) ($diskRequiredGb GB needed)"
                if ($free.gb -lt $diskRequiredGb) {
                    Warn "Disk free $($free.gb) GB is below the $diskRequiredGb GB needed. The download can fail."
                }
            }
            if ($gpu.name -and $gpu.vram) { Kv 'GPU' "$($gpu.name), $($gpu.vram) MiB, driver $($gpu.driver)" }
            elseif ($gpu.name)            { Kv 'GPU' $gpu.name }
            else                          { Kv 'GPU' 'not readable; checks skipped' }
            Kv 'Port'     $port
            Kv 'Duration' '10-40 min download, then about 8 min first-run warm-up'
            Say ''

            if ($yes) {
                Say 'You set MEL_YES, so the installer continues.'
            } elseif ($piped) {
                Say 'The installer has no console for a question. It continues.'
            } elseif (-not (Confirm-Continue)) {
                Say 'Cancelled.'
                Fail 4; return
            }
            Say ''

            Say "The installer downloads $image."
            docker pull $image
            if ($LASTEXITCODE -ne 0) {
                Err 'image pull failed.'
                Detail 'not found'       'the tag changed or is not public; ask for the current name'
                Detail 'no space left'   'free space; docker keeps the completed layers'
                Detail 'toomanyrequests' 'anonymous pull limit; docker login with a free account'
                Detail 'otherwise'       'network; re-run this command to resume'
                Fail 5; return
            }
            Say ''
        } elseif (-not $upd.pulled) {
            [void](Update-Image)
        }

        Say 'The installer starts the container.'
        # Keep what docker said: this was `*> $null` once, which threw away the one useful
        # sentence and then blamed the graphics card for every failure, port clashes included.
        # Same port loop as get.sh. The port test above cannot see a port that another
        # container publishes. On a clash, the loop tries the next candidate.
        $txt = ''; $started = $false; $conflict = $false
        foreach ($p in $candidates) {
            $runErr = docker run -d --gpus all -p "127.0.0.1:${p}:8080" `
                        --restart unless-stopped --label $label --name $name $image 2>&1
            if ($LASTEXITCODE -eq 0) { $port = $p; $started = $true; break }
            # A `docker run -d` that fails after it creates the container leaves the name in
            # use, which sends every later run into the reuse branch above, for good. Remove
            # that container only if this run created it. This was an unconditional
            # `docker rm -f` once, which can remove a container with your voice in it.
            Remove-Ours
            $txt = ($runErr | Out-String)
            # NOT a bare 'bind': OCI and nvidia-container-cli failures say "bind mount" too.
            if ($txt -match 'already allocated|address already in use') { continue }
            # The name is in use: a container came here after the check above. Use it.
            if ($txt -match 'is already in use by container') { $conflict = $true }
            break
        }
        if ($conflict) {
            $port = Start-Existing
            if (-not $port) { Fail 6; return }
        } elseif (-not $started) {
            if ($txt -match 'already allocated|address already in use') {
                Err "ports $($ports[0])-$($ports[-1]) are all in use."
                Detail 'Action' 'free one, then re-run this command'
            } else {
                Err 'container failed to start.'
                ($txt -split "`n" | Where-Object { $_.Trim() } | Select-Object -First 3) |
                    ForEach-Object { Detail 'Docker' $_.Trim() }
                Detail 'Needs'    'NVIDIA GPU with 12 GB VRAM, current driver, WSL 2 backend'
            }
            Fail 6; return
        } else {
            $created = $true
        }
    }

    # Which dashboard can this console draw? Worked out HERE, before the readiness wait,
    # because the not-ready path below prints the reopen command too, and get.sh builds its
    # TOPCMD at the same point. `iris top` runs inside the container, where stdout is always
    # UTF-8, so it cannot detect a legacy conhost itself. Windows Terminal, VS Code and
    # ConEmu announce themselves; anything else gets the plain-text rung.  ste-ignore:W2
    $tui = @()
    if (-not ($env:WT_SESSION -or $env:TERM_PROGRAM -or $env:ConEmuANSI -or $env:IRIS_TUI)) {
        $tui = @('-e', 'IRIS_TUI=simple')
    }
    if ($env:IRIS_TUI) { $tui = @('-e', "IRIS_TUI=$($env:IRIS_TUI)") }
    $simple = $tui -contains 'IRIS_TUI=simple'
    # Every printed reopen command must carry the same flag, or it undoes this detection.
    $topCmd = if ($tui.Count -eq 2) { "docker exec -it -e $($tui[1]) $name iris top" }
              else { "docker exec -it $name iris top" }

    # ---- readiness ---------------------------------------------------------------------
    # Poll 127.0.0.1, not localhost: Windows resolves localhost to ::1 first, Docker publishes
    # IPv4 only, and Invoke-RestMethod does not fall back the way a browser does.
    #
    # But "ok":true does not mean ready. The engine answers /health when its server starts.
    # Then the voice model loads, for minutes on a cold start. The voice_ready field says when
    # the model can speak. Until then, the installer shows two facts from /status: the phase,
    # and the GPU memory in use, which climbs while the model loads. For an older image with
    # no voice_ready field, "ok":true is ready.
    #
    # -UseBasicParsing everywhere: without it, Windows PowerShell 5.1 parses with the
    # Internet Explorer engine, which is absent or not set up on many machines.
    $url = "http://localhost:$port/studio"
    $api = "http://127.0.0.1:$port/api/v1"
    $up = $false; $ready = $false; $dead = $null; $health = $null
    $t0 = Get-Date
    $ticked = $false
    $lastCheck = -20
    while (((Get-Date) - $t0).TotalSeconds -lt $readyTimeoutS) {
        try {
            $health = Invoke-RestMethod "$api/health" -TimeoutSec 2 -UseBasicParsing
            if ($health.ok) {
                $up = $true
                if (-not ($health.PSObject.Properties.Name -contains 'voice_ready') -or $health.voice_ready) {
                    $ready = $true; break
                }
            }
        } catch { }
        $el = [int]((Get-Date) - $t0).TotalSeconds
        # A container that exited, or that loops under `--restart unless-stopped`, never
        # answers. To wait out the whole budget and then say so is the worst of both.
        # Once in 20 s, measured from the last inspection. `$el % 20 -lt 3` missed whole
        # windows when one pass took longer than 3 s.
        if ($el - $lastCheck -ge 20) {
            $lastCheck = $el
            $st = docker inspect -f '{{.State.Status}} {{.State.RestartCount}}' $name 2>$null
            if ($st) {
                $p = (("$st" -replace "`r", '').Trim() -split '\s+')
                $restarts = 0
                if ($p.Count -gt 1) { [void][int]::TryParse($p[1], [ref]$restarts) }
                # A healthy container never restarts, so any repeat is a crash loop.
                if ($p[0] -in 'exited', 'dead', 'restarting' -or $restarts -ge 2) {
                    $dead = @{ status = $p[0]; restarts = $restarts }
                    break
                }
            }
        }
        $suffix = ''
        if ($up) {
            try {
                $status = Invoke-RestMethod "$api/status" -TimeoutSec 2 -UseBasicParsing
                $parts = @()
                if ($status.phase) { $parts += "$($status.phase)" }
                if ($status.gpu -and $status.gpu.vram_used_mb) {
                    $parts += "$($status.gpu.vram_used_mb) MiB GPU memory in use"
                }
                if ($parts.Count) { $suffix = " ($($parts -join '; '))" }
            } catch { }
            Tick 'The voice model loads' $el $suffix
        } else {
            if ($el -ge 150) { $suffix = " (cold start; run docker logs -f $name to see more)" }
            Tick 'The engine starts' $el $suffix
        }
        $ticked = $true
        Start-Sleep -Seconds 2
    }
    if ($ticked) { TickEnd }
    $elapsed = [int]((Get-Date) - $t0).TotalSeconds

    if (-not $ready) {
        if ($dead) {
            # One message for two states: a container that exited once, and one that loops
            # under `--restart unless-stopped`. The State row says which of the two it is.
            Err 'the container does not stay active.'
            Detail 'State' "$($dead.status), $($dead.restarts) restarts"
            $log = docker logs --tail 30 $name 2>&1
            (("$($log | Out-String)") -split "`n" | Where-Object { $_.Trim() } |
                Select-Object -Last 12) | ForEach-Object { Detail 'Log' $_.TrimEnd() }
            Detail 'Causes' "VRAM below 12 GB; driver below $driverMin; another program has the GPU"
            Detail 'Retry'  "docker start $name"
            Detail 'Reset'  "docker rm -f $name, then re-run this command"
            Fail 7; return
        }
        if ($up) {
            Warn "the engine is active, but the voice model is not ready after ${elapsed}s."
            Detail 'Cause'  'the voice model continues to load in the background'
            Detail 'Result' 'the studio opens, but it cannot speak until the model is ready'
        } else {
            Warn "the engine is not ready after ${elapsed}s. It continues to start in the background."
        }
        Say ''
        Kv 'Studio'    $url
        Kv 'Progress'  "docker logs -f $name"
        Kv 'Dashboard' $topCmd
        Kv 'Stop'      "docker stop $name"
        Say ''
        Fail 7; return
    }

    if ($elapsed -ge 2) { Say "The engine started in ${elapsed}s." }
    Say 'Ready.'

    # `voice_installed` is false on a BYO image with no voice: it speaks nothing until you add
    # one. An older image omits the field: treat that as a normal install.
    $noVoice = ($health.PSObject.Properties.Name -contains 'voice_installed') -and
               (-not $health.voice_installed)

    # The BYO edition installs a synthetic seed voice at its first start, so voice_installed
    # is true there before you add a voice. "A voice" is not "your voice". GET /api/v1/voice
    # tells them apart: "override" is false until you upload a clip, and
    # baked_voice_synthetic is true while the seed is the voice. For an image without that
    # field, the edition from /status ("byo") is the fallback.
    $seed = $false
    if (-not $noVoice) {
        try {
            $v = Invoke-RestMethod "$api/voice" -TimeoutSec 3 -UseBasicParsing
            $vp = $v.PSObject.Properties.Name
            if ($vp -contains 'override' -and $v.override -is [bool] -and -not $v.override) {
                if ($vp -contains 'baked_voice_synthetic') {
                    $seed = [bool]$v.baked_voice_synthetic
                } else {
                    try {
                        $sj = Invoke-RestMethod "$api/status" -TimeoutSec 3 -UseBasicParsing
                        $seed = ("$($sj.edition)" -eq 'byo')
                    } catch { }
                }
            }
        } catch { }
    }

    Start-Process $url | Out-Null
    if ($noVoice) { Warn 'this build has no voice; nothing plays until you add one.' }
    if ($seed) { Say 'The voice is a synthetic placeholder. Add your own voice in the studio.' }

    # One line about the dashboard we are about to attach, because it takes the screen next.
    if (-not $piped) {
        $panes = if ($simple) { 'read-only on this console' } else { 'Tab switches panes' }
        if ($keep) { Say "Dashboard: $panes; Ctrl-C closes it and Mel stays live." }
        else       { Say "Dashboard: $panes; Ctrl-C closes it and stops Mel." }
    }

    # Attach only on a real terminal: `docker exec -it` fails with a TTY complaint when piped.
    # The dashboard is the session (owner, 2026-07-21): when it closes, the container stops.
    # No GPU or RAM then stays with a server that nobody watches. MEL_KEEP_RUNNING opts out.
    $attached = $false
    if (-not $piped) {
        $watchdog = $null
        if (-not $keep) { $watchdog = Start-Watchdog $PID $name $startedDocker }
        docker exec -it @tui $name iris top
        $exit = $LASTEXITCODE
        if ($watchdog) { Stop-Process -Id $watchdog.Id -ErrorAction SilentlyContinue }
        # 125/126/127 are docker-level "could not exec" failures (ste-ignore: docker's wording):
        # must not claim a session and must not tear down what was just declared live.
        $running = (docker inspect -f '{{.State.Running}}' $name 2>$null) -eq 'true'
        $attached = $running -and ($exit -notin 125, 126, 127)
    }

    # Printed last, always: `iris top` takes the alternate screen a second after the lines
    # above appear, and gives it back on exit, which erases them. These lines land after.
    Say ''
    $stopped = $false; $desktopStopped = $false
    if ($attached -and -not $keep) {
        Say 'The dashboard closed. The installer stops the container.'
        docker stop $name *> $null
        if ($LASTEXITCODE -ne 0) {
            Warn 'the installer cannot stop the container.'
            Detail 'Action' "docker stop $name"
        } else {
            Say 'Container stopped.'
            $stopped = $true
        }
        # The container's RAM returns on stop, but Docker Desktop's VM keeps its own baseline
        # until Docker Desktop itself stops. Only undo what this run did.
        if ($startedDocker) {
            if (Stop-DockerDesktop) {
                Say 'Docker Desktop stopped.'
                $desktopStopped = $true
            } else {
                Warn 'Docker Desktop is still active.'
                Detail 'Action' 'quit Docker Desktop from the system tray to free its memory'
            }
        }
        Say ''
        Kv 'Start' $installCmd
        Kv ''      "docker start $name"
        # A stopped container serves no page. Say so, or the studio link reads as broken.
        if ($stopped) { Kv 'Studio' "$url (offline until you start the container)" }
    } else {
        Kv 'Studio'    $url
        Kv 'Dashboard' $topCmd
        Kv 'Stop'      "docker stop $name"
        if (-not $keep -and -not $piped) { Kv 'Keep alive' '$env:MEL_KEEP_RUNNING=1 before the install command' }
    }

    # `docker cp` and `docker exec` need an active container. After the stop above, the first
    # command must start it again (and Docker Desktop before it, if this run stopped it).
    if ($noVoice -or $seed -or $upd.backup) {
        if ($noVoice)  { Kv 'Voice' 'none installed; nothing plays until you add one' }
        elseif ($seed) { Kv 'Voice' 'a synthetic placeholder; add your own voice to replace it' }
        # The clip that the update copied out, so the add lines point at a real file.
        if ($upd.backup) { Kv 'Backup' "$($upd.backup).wav, transcript in $($upd.backup).txt" }
        Kv 'Install' 'in the studio: a 3-40 s clip of one speaker, plus its transcript'
        if ($desktopStopped) { Kv '' 'start Docker Desktop, then:' }
        if ($stopped) { Kv '' "docker start $name" }
        Kv ''        ('docker cp "' + $upd.clip + '" ' + $name + ':/app/clip.wav')
        Kv ''        ('docker exec -it ' + $name + ' iris voice add /app/clip.wav --text "transcript"')
    }

    # A delete of the image does not return the space: Docker's virtual disk grows and never
    # shrinks. Said in full on the run that installed Mel, in one line on every run after.
    Kv 'Remove' "docker rm -f $name; docker rmi $image"
    if ($created) {
        Kv '' 'that also deletes any voice installed in the container'
        if ($disk) {
            # Optimize-VHD is in the Hyper-V module, which Windows Home does not have (and
            # Pro has only when Hyper-V is on). diskpart is in every edition.
            if (Get-Command Optimize-VHD -ErrorAction SilentlyContinue) {
                Kv 'Reclaim' 'quit Docker Desktop, then in an admin PowerShell:'
                Kv ''        "Optimize-VHD -Path `"$disk`" -Mode Full"
            } else {
                Kv 'Reclaim' 'quit Docker Desktop, then run diskpart as admin. In diskpart, type:'
                Kv ''        "select vdisk file=`"$disk`""
                Kv ''        'compact vdisk'
            }
        }
    }
    Say ''
    $global:LASTEXITCODE = 0
}

Start-Mel
