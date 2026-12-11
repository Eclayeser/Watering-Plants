# End-to-end test of install.ps1 on Windows, the way a user would run it:
# fresh install on a PC without Node.js (downloaded from nodejs.org), start, save a pot,
# update while the app is running, and start again.
# Runs in GitHub Actions and can be run by hand: powershell -File tests\install-test.ps1
# Everything happens in a temporary folder; the real desktop and user folder are not touched.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$src = Split-Path -Parent $PSScriptRoot
$work = Join-Path ([IO.Path]::GetTempPath()) ('pwtest-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$dir = Join-Path $work 'home\Plant Watering'   # a space in the path, on purpose
$url = 'http://127.0.0.1:8765'
$script:passed = 0; $script:failed = 0

function Check([string]$name, [bool]$ok) {
    if ($ok) { $script:passed++; Write-Host "PASS  $name" } else { $script:failed++; Write-Host "FAIL  $name" }
}
function Test-Up { try { Invoke-RestMethod "$url/api/ping" -TimeoutSec 2 | Out-Null; $true } catch { $false } }
function Wait-Up([int]$seconds = 30) { for ($i = 0; $i -lt $seconds; $i++) { if (Test-Up) { return $true }; Start-Sleep 1 }; $false }
function Wait-Down { for ($i = 0; $i -lt 20; $i++) { if (-not (Test-Up)) { return $true }; Start-Sleep 1 }; $false }
function Start-App { Start-Process -FilePath (Join-Path $dir 'Start Plant Watering.bat') -ArgumentList '--no-open' -WorkingDirectory $dir -WindowStyle Hidden | Out-Null }

try {
    # Package the app the way GitHub does: one top folder inside a .zip
    $stage = Join-Path $work 'stage\Watering-Plants-main'
    New-Item -ItemType Directory -Force $stage | Out-Null
    Get-ChildItem -Force $src | Where-Object { $_.Name -notin @('.git', 'data', 'runtime', 'example', 'node_modules') } |
        ForEach-Object { Copy-Item $_.FullName -Destination $stage -Recurse -Force }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = Join-Path $work 'app.zip'
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip, 'Optimal', $true)

    $env:PLANT_WATERING_SOURCE = $zip
    $env:PLANT_WATERING_DIR = $dir
    $env:PLANT_WATERING_NO_START = '1'
    $env:PLANT_WATERING_SHORTCUT_DIR = Join-Path $work 'desktop'
    New-Item -ItemType Directory -Force $env:PLANT_WATERING_SHORTCUT_DIR | Out-Null
    # A PC without Node.js: only Windows' own folders on the PATH.
    $env:Path = "$env:SystemRoot\system32;$env:SystemRoot;$env:SystemRoot\System32\WindowsPowerShell\v1.0"

    Write-Host '=== Fresh install (like irm ... | iex) ==='
    powershell -NoProfile -Command "Get-Content -Raw '$src\install.ps1' | iex"
    Check 'app files installed' (Test-Path (Join-Path $dir 'server.js'))
    Check 'Node.js downloaded from nodejs.org' (Test-Path (Join-Path $dir 'runtime\node\node.exe'))
    Check 'desktop shortcut created' (Test-Path (Join-Path $env:PLANT_WATERING_SHORTCUT_DIR 'Plant Watering.lnk'))

    Write-Host '=== Start ==='
    Start-App
    Check 'app starts' (Wait-Up)
    Check 'data is kept in the install folder' ((Invoke-RestMethod "$url/api/ping").dataDir -eq (Join-Path $dir 'data'))
    $body = '{"name":"Test pot","intervalDays":3,"amountMl":200,"lastWatered":"2026-01-01","notes":"must survive the update","photo":null}'
    Invoke-RestMethod -Method Post "$url/api/plants" -ContentType 'application/json' -Body $body | Out-Null
    $before = (Get-FileHash (Join-Path $dir 'data\plants-data.json')).Hash

    Write-Host '=== Update while the app is running (double-click installer) ==='
    $log = cmd /c "`"$src\Install Plant Watering.bat`"" 2>&1 | Out-String
    Check 'update closed the running app' (Wait-Down)
    Check 'update kept the downloaded Node.js' ($log -match 'already there')
    Check 'update left the data untouched' ((Get-FileHash (Join-Path $dir 'data\plants-data.json')).Hash -eq $before)

    Write-Host '=== Start again ==='
    Start-App
    Check 'app starts after the update' (Wait-Up)
    Check 'saved pot still there' (((Invoke-RestMethod "$url/api/plants").plants | Where-Object name -eq 'Test pot') -ne $null)
    Invoke-RestMethod -Method Post "$url/api/shutdown" -Headers @{ 'X-Plant-Watering' = 'shutdown' } | Out-Null
    Check 'app closes when asked by the installer' (Wait-Down)
}
catch {
    $script:failed++
    Write-Host "FAIL  $($_.Exception.Message)"
}
finally {
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host "$script:passed passed, $script:failed failed"
if ($script:failed -gt 0) { exit 1 }
