# Test suite for public/get.ps1. Walks every branch with docker, nvidia-smi, CIM and the
# health endpoint stubbed. It asserts the exit code, the text, and the stream that each
# line goes to. No Docker, no downloads.
#
#   powershell -NoProfile -File scripts\test-get.ps1            run everything
#   powershell -NoProfile -File scripts\test-get.ps1 -Only amd  run one scenario
#
# Each scenario runs in its own process, so no stub and no $LASTEXITCODE reaches the next.
param(
    [string] $Only,
    [string] $Scenario,
    [switch] $Child,
    [string] $Target
)

$ErrorActionPreference = 'Continue'
$source = Join-Path $PSScriptRoot '..\public\get.ps1'

# ---- expectations ----------------------------------------------------------------------
# code: expected $LASTEXITCODE.  out and err: fragments that MUST appear on that stream.
# The split is the point: facts go to stdout, problems go to stderr.
$cases = [ordered]@{
    nodocker      = @{ code = 2; err = @('Error: this machine does not have Docker Desktop') }
    enginedown    = @{ code = 2; err = @('Error: the Docker engine is not active') }
    wincontainers = @{ code = 2; err = @('Windows-containers mode') }
    amd           = @{ code = 3; err = @('Error: this machine has no NVIDIA GPU', 'Detected', 'AMD Radeon', 'Override') }
    smallgpu      = @{ code = 3; err = @('below the 10240 MiB minimum', 'GTX 1660') }
    noplumbing    = @{ code = 3; err = @('Docker cannot access the GPU', 'nvidia-container-cli', 'WSL 2') }
    decline       = @{ code = 4; out = @('Continue? [Y/n]', 'Cancelled.') }   # ste-ignore:P1 the prompt's own text
    pullfail      = @{ code = 5; err = @('Error: image pull failed', 'toomanyrequests') }
    runfail       = @{ code = 6; err = @('Error: container failed to start', 'Docker') }
    portsbusy     = @{ code = 6; err = @('ports 8080-8083 are all in use') }
    # Another container holds 8080: the port test cannot see that, docker can. Move on.
    portclash     = @{ code = 0; out = @('Ready.'); no = @('are all in use') }
    # The name became taken between the check and the start: use that container.
    conflict      = @{ code = 0; out = @('The installer starts the container iris-voice', 'Ready.') }
    crashloop     = @{ code = 7; err = @('does not stay active', 'restarting, 4 restarts', 'Log', 'Reset') }   # ste-ignore:V1 docker's state words
    # A container that exits ONCE, restarts 0. The crashloop stub meets both halves of
    # `-in exited,dead,restarting -or restarts -ge 2`, so only this case can catch a   # ste-ignore:V1 quotes the condition
    # precedence slip in that condition.   # ste-ignore:V1 the condition is code
    exitedonce    = @{ code = 7; err = @('does not stay active', 'exited, 0 restarts') }
    # Nothing readable about the GPU must NOT refuse: a false refusal turns away a machine
    # that works, which is the most consequential invariant in the script.
    nosmi         = @{ code = 0; out = @('not readable', 'Ready.') }
    # The override turns a refusal into a warning and continues.
    skipgpu       = @{ code = 0; out = @('Ready.'); err = @('You set MEL_SKIP_GPU_CHECK') }
    # IRIS_TUI must ride on every reopen command that gets printed, the not-ready one
    # included. This row was a literal without the flag until 2026-07-25, so a legacy
    # conhost was handed the command that undoes the detection above it.
    slow          = @{ code = 7; err = @('not ready after')
                       out = @('Studio', 'Progress',
                               'docker exec -it -e IRIS_TUI=simple iris-voice iris top') }
    # first and reuse attach the dashboard and then tear down, so they end on the stop
    # epilogue. The Studio row belongs to `keep`, the branch that keeps Mel live.
    first         = @{ code = 0
                       out  = @('Mel installer', 'Image', 'Download', 'Location', 'Disk free',
                                'GPU', 'Port', 'Duration', 'Continue? [Y/n]', 'Ready.',   # ste-ignore:P1 the prompt's own text
                                'The installer stops the container', 'Container stopped.', 'Start',
                                'offline until you start the container', 'Remove') }
    reuse         = @{ code = 0; out = @('The installer starts the container', 'Ready.', 'Container stopped.') }
    byo           = @{ code = 0; out = @('Voice', 'Install'); err = @('this build has no voice'); startFirst = $true }
    # /health answers before the voice model loads. "Ready." waits for voice_ready.
    warming       = @{ code = 0; out = @('The voice model loads', 'warming; 5321 MiB GPU memory in use', 'Ready.') }   # ste-ignore:V1 the engine's phase word
    warmtimeout   = @{ code = 7; out = @('Studio', 'Progress'); err = @('voice model is not ready after'); no = @('Ready.') }
    # The BYO seed voice: voice_installed is true, but it is not your voice.
    seed          = @{ code = 0; out = @('synthetic placeholder', 'iris voice add'); startFirst = $true }
    seedold       = @{ code = 0; out = @('synthetic placeholder', 'iris voice add') }
    ownvoice      = @{ code = 0; out = @('Ready.'); no = @('placeholder') }
    # A newer image: y replaces the container, after a backup of the voice clip. MEL_YES
    # keeps it. A failed backup keeps it too: the clip can be in there.
    update        = @{ code = 0; err = @('a new container does not have the voice')
                       out = @('A newer image is available', 'copied your voice clip',
                               'removes the container', 'Backup', 'Ready.') }
    updateyes     = @{ code = 0; out = @('keeps the current container', 'Ready.'); no = @('removes the container') }
    updatecpfail  = @{ code = 0; out = @('Ready.'); err = @('cannot copy your voice clip'); no = @('removes the container') }
    olddriver     = @{ code = 0; out = @('Ready.'); err = @('below the 551.61') }
    lowram        = @{ code = 0; out = @('Ready.'); err = @('System RAM 8 GB, below the 16 GB') }
    keep          = @{ code = 0; out = @('Studio', 'Dashboard', 'Stop') }
    yes           = @{ code = 0; out = @('You set MEL_YES') }
    # Only 1, true or yes turns a flag on. MEL_YES=0 counted as a yes until 2026-12.
    yeszero       = @{ code = 0; out = @('Continue? [Y/n]', 'Ready.') }   # ste-ignore:P1 the prompt's own text
}
# Set per scenario in the child process.
$envFor = @{ yes = @{ MEL_YES = '1' }; yeszero = @{ MEL_YES = '0' }; updateyes = @{ MEL_YES = '1' }; keep = @{ MEL_KEEP_RUNNING = '1' }
             skipgpu = @{ MEL_SKIP_GPU_CHECK = '1' }; slow = @{ IRIS_TUI = 'simple' } }

# The words that must never come back. The register is the deliverable.   ste-ignore
$banned = @('usually', 'should still', 'comfortable', 'close to the line', 'Nothing is wrong',   # ste-ignore
            'here is what', 'a bit', 'please', 'simply', 'unfortunately', 'feel free',   # ste-ignore
            'might want', 'of course', 'as you can see')   # ste-ignore

# ========================================================================================
# CHILD: stub the world, run the script, report the exit code.
# ========================================================================================
if ($Child) {
    $MelScenario = $Scenario
    function rc([int]$n) { & cmd /c "exit $n" }   # the only way a stub sets $LASTEXITCODE

    if ($MelScenario -eq 'nodocker') {
        # No `docker` function, and a PATH without Docker, so Get-Command fails for real.
        $env:PATH = "$env:SystemRoot\System32"
    } else {
        function docker {
            $j = (@($args | ForEach-Object { "$_" }) -join ' ')
            switch -Regex ($j) {
                '^info --format'          { if ($MelScenario -eq 'wincontainers') { 'windows' } else { 'linux' }; rc 0; return }
                '^info'                   { if ($MelScenario -eq 'enginedown') { rc 1 } else { rc 0 }; return }
                '^desktop stop'           { rc 0; return }
                '^ps -a --filter'         { if ($MelScenario -in 'reuse', 'byo' -or $MelScenario -like 'update*') { 'iris-voice' }; rc 0; return }
                '^start '                 { rc 0; return }
                '^port '                  { '127.0.0.1:8080'; rc 0; return }
                '^image inspect busybox'  { rc 1; return }
                # The update scenarios: the tag moved to a new image, the container runs the old one.
                '^image inspect -f'       { if ($MelScenario -like 'update*') { 'sha256:new' }; rc 0; return }
                '^inspect -f \{\{\.Image' { if ($MelScenario -like 'update*') { 'sha256:old' }; rc 0; return }
                '^image inspect '         { if ($MelScenario -in 'reuse', 'byo' -or $MelScenario -like 'update*') { rc 0 } else { rc 1 }; return }
                '^cp ' {
                    if ($MelScenario -eq 'updatecpfail') { 'Error response from daemon: permission denied'; rc 1 } else { rc 0 }
                    return
                }
                '^image rm '              { rc 0; return }
                '^run --rm --gpus all busybox' {
                    if ($MelScenario -eq 'noplumbing') {
                        'docker: Error response from daemon: OCI runtime create failed: nvidia-container-cli: initialization error: nvml error: driver not loaded: unknown'
                        rc 125
                    } else { rc 0 }
                    return
                }
                '^pull '                  { if ($MelScenario -eq 'pullfail') { rc 1 } else { '(stub) pull complete'; rc 0 }; return }
                '^run -d ' {
                    if ($MelScenario -eq 'portclash' -and $j -match '127\.0\.0\.1:8080:') {
                        'docker: Error response from daemon: Bind for 127.0.0.1:8080 failed: port is already allocated.'   # ste-ignore docker's own text
                        rc 125; return
                    }
                    if ($MelScenario -eq 'conflict') {
                        'docker: Error response from daemon: Conflict. The container name "/iris-voice" is already in use by container "0123abcd".'   # ste-ignore docker's own text
                        rc 125; return
                    }
                    if ($MelScenario -eq 'runfail') {
                        'docker: Error response from daemon: could not select device driver "" with capabilities: [[gpu]].'   # ste-ignore docker's own text
                        rc 125
                    } else { 'stubcontainerid'; rc 0 }
                    return
                }
                '^rm -f '                 { rc 0; return }
                '.+State\.Running'        { 'true'; rc 0; return }
                '^inspect -f ' {
                    switch ($MelScenario) {
                        'crashloop'  { 'restarting 4' }   # ste-ignore:V1 docker's state word
                        'exitedonce' { 'exited 0' }
                        default      { 'running 0' }   # ste-ignore:V1 docker's state word
                    }
                    rc 0; return
                }
                '^logs '                  { "server: torch.cuda.OutOfMemoryError: CUDA out of memory.`nserver: exiting"; rc 0; return }   # ste-ignore:V1 a log sample
                '^exec -it'               { rc 0; return }
                '^stop '                  { rc 0; return }
                default                   { rc 0; return }
            }
        }
    }

    # Never launch anything real; Start-Watchdog needs an object with .Id back.
    function Start-Process { param([Parameter(ValueFromRemainingArguments = $true)]$r)
        return [pscustomobject]@{ Id = 0 } }
    function Stop-Process { }
    # The Docker Desktop wait would take four real minutes otherwise.
    if ($MelScenario -eq 'enginedown') { function Start-Sleep { param([Parameter(ValueFromRemainingArguments = $true)]$r) } }

    $global:MelHealthCalls = 0
    function Invoke-RestMethod { param([Parameter(ValueFromRemainingArguments = $true)]$r)
        if ($MelScenario -in 'slow', 'crashloop', 'exitedonce') { throw 'no answer' }
        $u = "$($r[0])"
        if ($u -like '*/api/v1/voice') {
            switch ($MelScenario) {
                'seed'     { return [pscustomobject]@{ ok = $true; override = $false; baked_voice = $true
                                                       baked_voice_synthetic = $true; voice_installed = $true } }
                'seedold'  { return [pscustomobject]@{ ok = $true; override = $false; baked_voice = $true
                                                       voice_installed = $true } }
                'ownvoice' { return [pscustomobject]@{ ok = $true; override = [pscustomobject]@{ seconds = 7.5 }
                                                       baked_voice = $true; baked_voice_synthetic = $true
                                                       voice_installed = $true } }
                default    { throw 'not found' }   # an older image has no such route
            }
        }
        if ($u -like '*/api/v1/status') {
            $ed = if ($MelScenario -eq 'seedold') { 'byo' } else { 'personal' }
            return [pscustomobject]@{ ok = $true; phase = 'warming'; voice_ready = $false; edition = $ed
                                      gpu = [pscustomobject]@{ vram_used_mb = 5321 } }
        }
        # The server answers before the voice model is ready: one warm pass, then ready. Not
        # two: each pass sleeps 2 s, and on a slow runner two passes missed the 6 s limit.
        if ($MelScenario -eq 'warming') {
            $global:MelHealthCalls++
            return [pscustomobject]@{ ok = $true; voice_ready = ($global:MelHealthCalls -gt 1); voice_installed = $true }
        }
        if ($MelScenario -eq 'warmtimeout') {
            return [pscustomobject]@{ ok = $true; voice_ready = $false; voice_installed = $true }
        }
        $o = @{ ok = $true; voice_installed = $true }
        if ($MelScenario -eq 'byo') { $o.voice_installed = $false }
        return [pscustomobject]$o
    }
    function Read-Host { param([Parameter(ValueFromRemainingArguments = $true)]$r)
        if ($MelScenario -eq 'decline') { return 'n' }
        if ($MelScenario -eq 'update' -or $MelScenario -eq 'updatecpfail') { return 'y' }
        return ''
    }

    # The machine, stubbed for EVERY scenario. These two were defined for five scenarios and
    # four scenarios; the other eleven read the host's real card and RAM, so the verdict
    # changed with the developer's hardware. On a 4 GB laptop eleven scenarios take the $stop
    # branch and exit 3, and a real regression cannot be told apart from the noise. The
    # defaults below match the sh suite's stubs, so both suites describe one machine.
    function nvidia-smi {
        switch ($MelScenario) {
            'smallgpu'  { 'NVIDIA GeForce GTX 1660 Ti, 6144, 546.33'; rc 0 }
            'olddriver' { 'NVIDIA GeForce RTX 3090, 24576, 535.104'; rc 0 }
            # amd/skipgpu/nosmi: no driver, so no answer at all.
            'amd'       { rc 1 }
            'skipgpu'   { rc 1 }
            'nosmi'     { rc 1 }
            default     { 'NVIDIA GeForce RTX 4070 SUPER, 12282, 610.74'; rc 0 }
        }
    }
    function Get-CimInstance {
        param([Parameter(Position = 0)]$ClassName, [Parameter(ValueFromRemainingArguments = $true)]$r)
        if ($ClassName -eq 'Win32_VideoController') {
            if ($MelScenario -in 'amd', 'skipgpu') { return @([pscustomobject]@{ Name = 'AMD Radeon RX 7800 XT' }) }
            if ($MelScenario -eq 'nosmi') { return @() }
            return @([pscustomobject]@{ Name = 'NVIDIA GeForce RTX 4070 SUPER' })
        }
        if ($ClassName -eq 'Win32_ComputerSystem') {
            $ram = if ($MelScenario -eq 'lowram') { 8GB } else { 32GB }
            return [pscustomobject]@{ TotalPhysicalMemory = $ram }
        }
        return CimCmdlets\Get-CimInstance @PSBoundParameters
    }

    # Hold every candidate port for real, so Test-PortFree reports the truth.
    $held = @()
    if ($MelScenario -eq 'portsbusy') {
        foreach ($p in 8080, 8081, 8082, 8083) {
            try {
                $l = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p)
                $l.Start(); $held += $l
            } catch { }
        }
    }

    . $Target
    foreach ($l in $held) { try { $l.Stop() } catch { } }
    Write-Host "##EXIT=$global:LASTEXITCODE"
    exit 0
}

# ========================================================================================
# PARENT: patch a copy, run each scenario in its own process, compare.
# ========================================================================================
$tmp = Join-Path $env:TEMP ("mel-get-test-" + [IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
$patched = Join-Path $tmp 'get.ps1'
# Two patches, both needed to make the script testable without a console or a 10-minute wait:
# a redirected-stdin child would otherwise skip the prompt and the attach entirely.
$src = [IO.File]::ReadAllText($source)
foreach ($pair in @(@('[Console]::IsInputRedirected', '$false'), @('$readyTimeoutS  = 600', '$readyTimeoutS  = 6'))) {
    if (-not $src.Contains($pair[0])) { Write-Host "PATCH TARGET MISSING: $($pair[0])" -ForegroundColor Red; exit 1 }
    $src = $src.Replace($pair[0], $pair[1])
}
[IO.File]::WriteAllText($patched, $src)

$fail = 0
$run  = 0

# ---- static checks ---------------------------------------------------------------------
$bytes = [IO.File]::ReadAllBytes($source)
$nonAscii = @($bytes | Where-Object { $_ -gt 0x7F }).Count
if ($nonAscii -gt 0) { Write-Host "FAIL  ascii: $nonAscii bytes above 0x7F" -ForegroundColor Red; $fail++ }
else { Write-Host 'PASS  ascii' }
if ($src -notmatch "`r`n") { Write-Host 'FAIL  line endings: expected CRLF' -ForegroundColor Red; $fail++ }
else { Write-Host 'PASS  crlf' }
$e = $null; $t = $null
[void][System.Management.Automation.Language.Parser]::ParseFile($source, [ref]$t, [ref]$e)
if ($e.Count) { Write-Host "FAIL  parse: $($e[0].Message)" -ForegroundColor Red; $fail++ }
else { Write-Host 'PASS  parse' }
$hits = @($banned | Where-Object { [IO.File]::ReadAllText($source) -imatch [regex]::Escape($_) })
if ($hits.Count) { Write-Host "FAIL  copy lint: $($hits -join ', ')" -ForegroundColor Red; $fail++ }
else { Write-Host 'PASS  copy lint' }

# ---- scenarios -------------------------------------------------------------------------
foreach ($name in $cases.Keys) {
    if ($Only -and $name -ne $Only) { continue }
    $want = $cases[$name]
    $run++
    $so = Join-Path $tmp "$name.out"
    $se = Join-Path $tmp "$name.err"
    $argList = @('-NoProfile', '-File', $PSCommandPath, '-Child', '-Scenario', $name, '-Target', $patched)
    $envSet = @{}
    if ($envFor.ContainsKey($name)) { $envSet = $envFor[$name] }
    foreach ($k in $envSet.Keys) { Set-Item "env:$k" $envSet[$k] }
    $p = Start-Process powershell -ArgumentList $argList -NoNewWindow -Wait -PassThru `
            -RedirectStandardOutput $so -RedirectStandardError $se
    foreach ($k in $envSet.Keys) { Remove-Item "env:$k" -ErrorAction SilentlyContinue }

    $out = (Get-Content $so -Raw); if (-not $out) { $out = '' }
    $err = (Get-Content $se -Raw); if (-not $err) { $err = '' }
    $code = -1
    if ($out -match '##EXIT=(-?\d+)') { $code = [int]$Matches[1] }
    $out = ($out -replace '##EXIT=-?\d+', '')

    $problems = @()
    if ($code -ne $want.code) { $problems += "exit $code, expected $($want.code)" }
    # .Contains, not -like: a wildcard pattern reads "[Y/n]" as a character class.   # ste-ignore:P1
    foreach ($frag in @($want.out)) { if ($frag -and -not $out.Contains($frag)) { $problems += "stdout has no '$frag'" } }
    foreach ($frag in @($want.err)) { if ($frag -and -not $err.Contains($frag)) { $problems += "stderr has no '$frag'" } }
    # After the stop, `docker cp` and `docker exec` need `docker start` first.
    if ($want.startFirst) {
        $ol = @($out -split "`r?`n")
        $i = [array]::FindIndex($ol, [Predicate[string]]{ param($l) $l -like '*docker cp *' })
        if ($i -lt 1 -or $ol[$i - 1] -notlike '*docker start iris-voice*') {
            $problems += 'the line before docker cp is not docker start'
        }
    }
    # A line that must NOT be there, on either stream.
    foreach ($frag in @($want.no)) { if ($frag -and ($out + $err).Contains($frag)) { $problems += "output has '$frag'" } }
    # Problems belong on stderr, facts on stdout. A leak in either direction is a bug.
    if ($out -match '(?m)^(Error|Warning):') { $problems += 'Error/Warning found on stdout' }

    if ($problems.Count) {
        Write-Host ("FAIL  {0,-14} {1}" -f $name, ($problems -join '; ')) -ForegroundColor Red
        $fail++
    } else {
        Write-Host ("PASS  {0,-14} exit {1}" -f $name, $code)
    }
}

# ---- line budget -----------------------------------------------------------------------
# Two halves, split at the dashboard hand-off, because a reader meets them at different
# moments. The reader watches everything above it during the install. Everything below is
# the epilogue that stays on screen after the dashboard closes.
# The first epilogue is 11: without Optimize-VHD (Windows Home), the diskpart lines are one
# line longer. The machine decides which branch prints, so the limit holds both.
foreach ($budget in @(@('first', 16, 11), @('reuse', 6, 10))) {
    if ($Only -and $budget[0] -ne $Only) { continue }
    $f = Join-Path $tmp "$($budget[0]).out"
    if (-not (Test-Path $f)) { continue }
    $lines = @(Get-Content $f | Where-Object { $_.Trim() -and $_ -notmatch '##EXIT=' })
    $split = [array]::IndexOf(($lines | ForEach-Object { $_ -like 'Dashboard:*' }), $true)
    if ($split -lt 0) { $split = $lines.Count }
    $before = $split
    $after  = $lines.Count - $split
    foreach ($half in @(@('install', $before, $budget[1]), @('epilogue', $after, $budget[2]))) {
        if ($half[1] -gt $half[2]) {
            Write-Host ("FAIL  budget {0,-6} {1,-9} {2} lines, limit {3}" -f $budget[0], $half[0], $half[1], $half[2]) -ForegroundColor Red
            $fail++
        } else {
            Write-Host ("PASS  budget {0,-6} {1,-9} {2} lines, limit {3}" -f $budget[0], $half[0], $half[1], $half[2])
        }
    }
}

Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
Write-Host ''
if ($fail) { Write-Host "$fail failed of $run scenarios plus static checks" -ForegroundColor Red; exit 1 }
Write-Host "all passed ($run scenarios plus static checks)"
exit 0
