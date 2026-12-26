# Playlist Mixer: installation (easiest: double-click "Install.cmd")
# Spotify keeps its look; only the mixer features and the visualizer are added.
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot

function Say($t, $c = "Gray") { Write-Host $t -ForegroundColor $c }
function Stop-Install($t) { Say ""; Say $t Red; Say ""; exit 1 }

Say ""
Say "  Playlist Mixer for Spotify - Installation" Cyan
Say "  ------------------------------------------" Cyan
Say ""

# 1) Spotify: only the desktop version from spotify.com works (not the one from the Microsoft Store)
$desktop = Test-Path (Join-Path $env:APPDATA "Spotify\Spotify.exe")
$store = Get-AppxPackage -Name "SpotifyAB.SpotifyMusic" -ErrorAction SilentlyContinue
if (-not $desktop) {
    if ($store) {
        Stop-Install ("You have the Spotify version from the Microsoft Store. It does not support extensions.`n" +
            "Please uninstall it, install Spotify from https://www.spotify.com/download,`n" +
            "open it once and sign in, then run this installation again.")
    }
    Stop-Install ("Spotify was not found. Please install Spotify from https://www.spotify.com/download,`n" +
        "open it once and sign in, then run this installation again.")
}
Say "[1/3] Spotify found." Green

# 2) Spicetify (the tool that loads Spotify extensions, https://spicetify.app)
function Find-Spicetify {
    $c = Get-Command spicetify -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    $p = Join-Path $env:LOCALAPPDATA "spicetify\spicetify.exe"
    if (Test-Path $p) { return $p }
    return $null
}
$sp = Find-Spicetify
if (-not $sp) {
    Say ""
    Say "Extensions need Spicetify (free, open source, https://spicetify.app)." Yellow
    $a = Read-Host "Install Spicetify now? (y/n)"
    if ($a -notmatch '^[jJyY]') { Stop-Install "Cancelled. It does not work without Spicetify." }
    Say "Installing Spicetify ... (you can answer the question about the 'Marketplace' with n)" Yellow
    Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/spicetify/cli/main/install.ps1" | Invoke-Expression
    $sp = Find-Spicetify
    if (-not $sp) { Stop-Install "Spicetify could not be installed. Please install it by hand, see https://spicetify.app" }
}
Say "[2/3] Spicetify is ready." Green

# 3) Copy the extension and its "Playlist Mixer" page
$cfgDir = Split-Path (& $sp -c)
$extDir = Join-Path $cfgDir "Extensions"
$appDir = Join-Path $cfgDir "CustomApps\playlist-mixer"
New-Item -ItemType Directory -Force $extDir, $appDir | Out-Null
Copy-Item (Join-Path $here "playlistMixer.js") $extDir -Force
Copy-Item (Join-Path $here "CustomApps\playlist-mixer\*") $appDir -Force

# Spicetify writes its progress to stderr, which must not stop this script
$ErrorActionPreference = "Continue"
& $sp config extensions playlistMixer.js 2>&1 | Out-Null
& $sp config custom_apps playlist-mixer 2>&1 | Out-Null

Say "[3/3] Applying the changes and restarting Spotify ..." Green
$out = & $sp apply 2>&1 | Out-String
if ($out -match "backup apply") {
    # first use, or Spotify was updated: create a backup, then apply
    $out = & $sp backup apply 2>&1 | Out-String
}
if ($out -match "(?m)^\s*error\s") {
    Say $out
    Stop-Install ("Applying the changes failed (see the messages above). Common cause: Spotify was never opened or signed in.`n" +
        "Open Spotify once, sign in, close it, then install again.")
}

Say ""
Say "Done! Spotify is restarting." Green
Say "  • Left sidebar: 'Playlist Mixer'"
Say "  • Right-click playlists, songs or artists: 'Playlist Mixer'"
Say "  • Visualizer: bar icon at the bottom right of the playback bar"
Say "More in GUIDE.md. After a Spotify update, just run 'Install.cmd' again."
Say ""
