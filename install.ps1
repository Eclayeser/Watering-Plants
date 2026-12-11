# Plant Watering installer
#
# Downloads Plant Watering from GitHub (no GitHub account or git needed), downloads Node.js
# from nodejs.org if this PC doesn't have it, puts an icon on the desktop and starts the app.
# Run it again at any time to update the app: your plants, photos and posts are kept.
#
# Install with one command in PowerShell:
#   irm https://raw.githubusercontent.com/Eclayeser/Watering-Plants/main/install.ps1 | iex
#
# Optional settings (environment variables):
#   PLANT_WATERING_DIR     install folder (default: "Plant Watering" in your user folder)
#   PLANT_WATERING_SOURCE  a different download address or a local .zip of the app
#   PLANT_WATERING_NO_START=1  don't start the app at the end

& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'   # Windows PowerShell downloads far faster without the progress bar

    # --- Where the app is published on GitHub. ---
    $RepoUrl = 'https://github.com/Eclayeser/Watering-Plants'
    $Branch = 'main'
    # ----------------------------------------------------------------------------------------------

    $InstallDir = if ($env:PLANT_WATERING_DIR) { $env:PLANT_WATERING_DIR } else { Join-Path $HOME 'Plant Watering' }
    $Source = if ($env:PLANT_WATERING_SOURCE) { $env:PLANT_WATERING_SOURCE } else { "$RepoUrl/archive/refs/heads/$Branch.zip" }

    function Say([string]$text) { Write-Host "  $text" }
    function Step([string]$text) { Write-Host ''; Write-Host "  $text" -ForegroundColor Green }

    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('plant-watering-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        Add-Type -AssemblyName System.IO.Compression.FileSystem

        Write-Host ''
        Write-Host '  ===  Plant Watering installer  ===' -ForegroundColor Green
        Say "Installing into: $InstallDir"

        if ($Source -like '*YOUR-GITHUB-NAME*') {
            throw 'This installer is not set up yet: the GitHub address still says YOUR-GITHUB-NAME.'
        }

        # Never write into a folder that holds something other than Plant Watering.
        $updating = Test-Path (Join-Path $InstallDir 'server.js')
        if ((Test-Path $InstallDir) -and -not $updating -and (Get-ChildItem -Force $InstallDir | Select-Object -First 1)) {
            throw "The folder $InstallDir already exists and contains other files. Rename or move it, then run the installer again."
        }

        # When updating, close the app first if it is running from this folder.
        if ($updating) {
            try {
                $ping = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/api/ping' -TimeoutSec 2
                if ($ping.app -eq 'plant-watering' -and $ping.dataDir -eq (Join-Path $InstallDir 'data')) {
                    $listener = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
                    if ($listener) {
                        Say 'Closing the running Plant Watering so it can be updated...'
                        Stop-Process -Id $listener.OwningProcess -Force
                        Start-Sleep -Seconds 1
                    }
                }
            } catch { }
        }

        # 1. The app itself
        Step $(if ($updating) { 'Step 1 of 3: downloading the latest Plant Watering...' } else { 'Step 1 of 3: downloading Plant Watering...' })
        New-Item -ItemType Directory -Force $tmp | Out-Null
        $zip = Join-Path $tmp 'app.zip'
        if (Test-Path $Source) { Copy-Item $Source $zip } else { Invoke-WebRequest -UseBasicParsing -Uri $Source -OutFile $zip }
        # A ZIP file starts with the letters "PK". GitHub answers with a web page instead
        # when the repository is empty, private or renamed.
        $fs = [IO.File]::OpenRead($zip)
        try { $isZip = ($fs.ReadByte() -eq 0x50) -and ($fs.ReadByte() -eq 0x4B) } finally { $fs.Dispose() }
        if (-not $isZip) {
            throw "GitHub did not send the app. The repository may still be empty (nothing pushed yet), private, or renamed: $RepoUrl"
        }
        [IO.Compression.ZipFile]::ExtractToDirectory($zip, (Join-Path $tmp 'app'))
        $top = Get-ChildItem -Directory (Join-Path $tmp 'app') | Select-Object -First 1
        if (-not $top -or -not (Test-Path (Join-Path $top.FullName 'server.js'))) {
            throw 'The download does not contain Plant Watering. Check the GitHub address in the installer.'
        }
        New-Item -ItemType Directory -Force $InstallDir | Out-Null
        # Copy the app files over. The data folder (your plants, photos and posts) is never touched.
        $null = robocopy $top.FullName $InstallDir /E /XD (Join-Path $top.FullName 'data') (Join-Path $top.FullName 'runtime') /NFL /NDL /NJH /NJS /NP
        if ($LASTEXITCODE -ge 8) { throw "Copying the app files into $InstallDir failed." }
        Say 'Done.'

        # 2. Node.js, which runs the app
        Step 'Step 2 of 3: checking for Node.js...'
        $bundled = Join-Path $InstallDir 'runtime\node\node.exe'
        $haveNode = Test-Path $bundled
        if ($haveNode) {
            Say 'Node.js is already there.'
        } else {
            $system = Get-Command node -ErrorAction SilentlyContinue
            if ($system) {
                $version = (& $system.Source --version).Trim().TrimStart('v')
                if ([int]($version.Split('.')[0]) -ge 18) {
                    $haveNode = $true
                    Say "Using the Node.js already installed on this PC (version $version)."
                }
            }
        }
        if (-not $haveNode) {
            & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $InstallDir 'scripts\get-node.ps1') -AppDir $InstallDir
            if ($LASTEXITCODE -ne 0) { throw 'Node.js could not be downloaded.' }
        }

        # 3. Desktop icon
        Step 'Step 3 of 3: putting a Plant Watering icon on your desktop...'
        $shortcutArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $InstallDir 'scripts\create-shortcut.ps1'))
        if ($env:PLANT_WATERING_SHORTCUT_DIR) { $shortcutArgs += @('-Destination', $env:PLANT_WATERING_SHORTCUT_DIR) }
        & powershell @shortcutArgs | Out-Null
        if ($LASTEXITCODE -ne 0) { Say 'The desktop icon could not be created. You can start the app with "Start Plant Watering" in the folder above.' }
        else { Say 'Done.' }

        Write-Host ''
        Write-Host '  All done!' -ForegroundColor Green
        Say "Plant Watering is installed in: $InstallDir"
        Say 'From now on, open it with the "Plant Watering" icon on your desktop.'
        Say 'To update later, run this installer again. Your plants and photos are kept.'
        if (-not $env:PLANT_WATERING_NO_START) {
            Write-Host ''
            Say 'Starting Plant Watering now. Keep its black window open while you use it.'
            Start-Process -FilePath (Join-Path $InstallDir 'Start Plant Watering.bat') -WorkingDirectory $InstallDir
        }
        Write-Host ''
    }
    catch {
        $err = $_.Exception
        Write-Host ''
        Write-Host '  Sorry, the installation did not finish:' -ForegroundColor Red
        Write-Host "  $($err.Message)" -ForegroundColor Red
        if ($err -is [System.Net.WebException] -or $err.InnerException -is [System.Net.WebException] -or $err.GetType().Name -match 'Http') {
            Write-Host '  Check that this PC is connected to the internet, then try again.'
            Write-Host '  If the internet works, the app may not be published on GitHub (yet), or its address changed.'
        }
        Write-Host ''
    }
    finally {
        if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
    }
}
