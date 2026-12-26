# Playlist Mixer: removal (double-click "Uninstall.cmd"). Spicetify itself stays installed.
$ErrorActionPreference = "Continue"
$sp = (Get-Command spicetify -ErrorAction SilentlyContinue).Source
if (-not $sp) { $sp = Join-Path $env:LOCALAPPDATA "spicetify\spicetify.exe" }
if (-not (Test-Path $sp)) { Write-Host "Spicetify not found, nothing to remove." -ForegroundColor Yellow; exit 0 }

& $sp config extensions playlistMixer.js- 2>&1 | Out-Null
& $sp config custom_apps playlist-mixer- 2>&1 | Out-Null
$cfgDir = Split-Path (& $sp -c)
Remove-Item (Join-Path $cfgDir "Extensions\playlistMixer.js") -ErrorAction SilentlyContinue
Remove-Item (Join-Path $cfgDir "CustomApps\playlist-mixer") -Recurse -ErrorAction SilentlyContinue
& $sp apply 2>&1 | Out-Null
Write-Host ""
Write-Host "Playlist Mixer was removed. Spotify is restarting." -ForegroundColor Green
Write-Host "To get Spotify back without any Spicetify changes, run 'spicetify restore' in PowerShell."
Write-Host ""
