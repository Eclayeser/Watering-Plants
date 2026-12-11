# Downloads the current LTS version of Node.js from nodejs.org into <app folder>\runtime\node.
# Needs no administrator rights and installs nothing system-wide: deleting the folder removes it.
param([string]$AppDir = (Split-Path -Parent $PSScriptRoot))

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Windows PowerShell downloads far faster without the progress bar
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.IO.Compression.FileSystem

$code = 0
$runtime = Join-Path $AppDir 'runtime'
$staging = Join-Path $runtime 'download'
try {
    $arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    $arch = switch ($arch) { 'AMD64' { 'x64' } 'ARM64' { 'arm64' } default { 'x86' } }

    $releases = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json'
    $release = $releases | Where-Object { $_.lts -and ($_.files -contains "win-$arch-zip") } | Select-Object -First 1
    if (-not $release) { throw "nodejs.org has no Node.js download for this kind of PC ($arch)." }

    $version = $release.version
    $name = "node-$version-win-$arch"
    $base = "https://nodejs.org/dist/$version"
    Write-Host "  Downloading Node.js $version from nodejs.org (about 30 MB, only needed once)..."

    if (Test-Path $staging) { Remove-Item -Recurse -Force $staging }
    New-Item -ItemType Directory -Force $staging | Out-Null
    $zip = Join-Path $staging "$name.zip"
    Invoke-WebRequest -UseBasicParsing -Uri "$base/$name.zip" -OutFile $zip

    # Compare the download with the checksum list published by nodejs.org.
    $sums = (Invoke-WebRequest -UseBasicParsing -Uri "$base/SHASUMS256.txt").Content
    $line = ($sums -split "`n") | Where-Object { $_ -match ('\s' + [regex]::Escape("$name.zip") + '\s*$') } | Select-Object -First 1
    $expected = if ($line) { ($line.Trim() -split '\s+')[0] } else { '' }
    $actual = (Get-FileHash $zip -Algorithm SHA256).Hash
    if (-not $expected -or $actual -ne $expected) { throw 'The Node.js download is damaged (its checksum does not match). Please try again.' }

    Write-Host '  Unpacking Node.js...'
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, (Join-Path $staging 'x'))
    $target = Join-Path $runtime 'node'
    if (Test-Path $target) { Remove-Item -Recurse -Force $target }
    Move-Item (Join-Path $staging "x\$name") $target
    $installed = & (Join-Path $target 'node.exe') --version
    Write-Host "  Node.js $installed is ready."
}
catch {
    Write-Host ''
    Write-Host "  Node.js could not be downloaded: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host '  Check that this PC is connected to the internet, then try again.'
    $code = 1
}
finally {
    if (Test-Path $staging) { Remove-Item -Recurse -Force $staging -ErrorAction SilentlyContinue }
}
exit $code
