# Puts a "Plant Watering" icon on the desktop that starts the app and opens it in the browser.
param([string]$Destination = [Environment]::GetFolderPath('Desktop'))
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root 'Start Plant Watering.bat'
$iconFile = Join-Path $root 'assets\plant-watering.ico'
$link = Join-Path $Destination 'Plant Watering.lnk'

try {
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($link)
    $shortcut.TargetPath = $target
    $shortcut.WorkingDirectory = $root
    $shortcut.IconLocation = "$iconFile,0"
    $shortcut.Description = 'Open Plant Watering'
    $shortcut.Save()
    Write-Host ''
    Write-Host '  Done! A "Plant Watering" icon is now on your desktop.'
    Write-Host '  Double-click it whenever you want to check on your plants.'
    Write-Host ''
    Write-Host '  If you move this folder, run "Create desktop shortcut" again.'
} catch {
    Write-Host ''
    Write-Host "  Sorry, the shortcut could not be created: $($_.Exception.Message)"
    Write-Host '  You can still start the app by double-clicking "Start Plant Watering" in this folder.'
    exit 1
}
