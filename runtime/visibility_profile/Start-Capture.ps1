param([Parameter(Mandatory=$true)][ValidateSet('native','m2')][string]$Label,
      [switch]$NoDeep, [switch]$NoCallers)
$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:USERPROFILE 'Zomboid\CV_visibility_profile'
if (-not (Test-Path $folder)) { throw "Profiler directory missing. Launch game with CV_VisibilityProfile enabled; check console.txt for [CV_VIS_PROFILE] ready." }
$request = Join-Path $folder 'capture.request'
if (Test-Path $request) { throw 'A capture request is already pending.' }
$flags = @($Label)
if (-not $NoDeep) { $flags += 'deep' }
if (-not $NoCallers) { $flags += 'callers' }
$tmp = Join-Path $folder ('request-' + $PID + '.tmp')
Set-Content -LiteralPath $tmp -Value ($flags -join ' ') -Encoding ascii
Move-Item -LiteralPath $tmp -Destination $request
Write-Host 'Request queued. Return to the game now. Capture begins in about 5 seconds, lasts 35 seconds.'
Write-Host "Results: $folder"
