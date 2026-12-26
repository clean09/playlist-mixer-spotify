# Playlist Mixer for Spotify

**A Spicetify extension that builds playlists and mixes them like a DJ.** It picks the order, chooses where each song hands over to the next, and saves the transitions as custom transitions in Spotify's own Mix, where you can still edit them.

**[Download for Windows](https://github.com/clean09/playlist-mixer-spotify/releases/latest)**

Want the same idea for your own audio files, without Spotify? See [segue-mixer](https://github.com/clean09/segue-mixer).

> Unofficial, not affiliated with Spotify; use at your own risk.

## Install

1. Download `Playlist-Mixer.zip` from the [latest release](https://github.com/clean09/playlist-mixer-spotify/releases/latest) and unpack it.
2. Double-click `Installieren.cmd` and follow the prompts. Spotify restarts when it is done.

Requirements:

- Windows
- Spotify Desktop from [spotify.com](https://www.spotify.com/download) (not the Microsoft Store version), started and signed in once
- Spotify Premium for mixed playlists
- [Spicetify](https://spicetify.app): the installer offers to set it up if it is missing

To remove it, double-click `Deinstallieren.cmd`. After a Spotify update, run `Installieren.cmd` again.

## Features

- **New playlists** from a theme, optionally with artists or songs as seeds. You accept or reject each suggestion.
- **Existing playlists:** replace automatic transitions, reorder and remix, or add songs at the position with the best transitions. Pin songs, keep your own transitions, restore the previous state.
- **Inside Spotify's Mix view:** improve all transitions, or recompute a single one.
- **Vocal-aware volume:** when only one of the two songs sings during a transition, it is briefly raised.
- **Learns from mixes** in your library: preset, length and curves that people chose in similar situations.
- **New releases:** watches the artists of a playlist and suggests (or adds) songs that fit.
- **Visualizer** with WebGL styles, lyrics and themes.

Read the full guide in [English](docs/GUIDE.md) or [German](docs/ANLEITUNG.md).

## How the planner chooses a transition

It works on the analysis data Spotify has for each song: beat grid, vocal activity, low/mid/high waveform, tempo, key and the points other users picked in their mixes.

For each pair of songs it scores many candidates (exit point, entry point, length in bars or seconds, loop):

- no two voices at once, no sentence cut off, no entry in the middle of a line
- downbeats and phrase boundaries, bass overlap, key distance (Camelot), energy
- not skipping too much of either song
- your preferred transition length, and what was learned from real mixes

If the tempos are within about 8 %, the transition can be beatmatched. Otherwise it is planned without a beat, kept short, and usually gets an echo or reverb tail. The playlist order is then optimized so that the sum of all transitions is as good as possible.

## Develop

Needs [Node.js](https://nodejs.org/) 22.2 or newer. There are no dependencies.

```bash
npm run build     # src/*.js -> playlistMixer.js
npm test          # syntax, build is up to date, planner with synthetic songs
npm run package   # dist/Playlist-Mixer.zip
```

The files in `src/` are slices of one function, joined in file name order. Edit them, not `playlistMixer.js`. To try a change, build, package, unpack the ZIP and run `Installieren.cmd`.

| Folder | What's inside |
| --- | --- |
| `src/` | The extension |
| `CustomApps/` | The "Playlist Mixer" page in Spotify's sidebar |
| `tools/` | Build and packaging scripts |
| `test/` | `npm test` |

## Known limits

- The user interface is in German.
- It uses internal Spotify interfaces and can break after a Spotify update.
- Beatmatching only works up to about 8 % tempo difference.

## Installation auf Deutsch

`Playlist-Mixer.zip` aus dem [neuesten Release](https://github.com/clean09/playlist-mixer-spotify/releases/latest) laden, entpacken und `Installieren.cmd` doppelklicken. Du brauchst Windows, die Spotify-Desktop-Version von spotify.com (nicht aus dem Microsoft Store) und für gemixte Playlists Premium. Spicetify richtet das Skript auf Nachfrage selbst ein. Entfernen mit `Deinstallieren.cmd`.

## Contribute

New here? Pick a [good first issue](https://github.com/clean09/playlist-mixer-spotify/labels/good%20first%20issue) and read [CONTRIBUTING.md](CONTRIBUTING.md). Most tasks can be done and tested without Spotify.

Thanks to everyone who has made it better:

<a href="https://github.com/clean09/playlist-mixer-spotify/graphs/contributors"><img src="https://contrib.rocks/image?repo=clean09/playlist-mixer-spotify" alt="Contributors"></a>

More projects with beginner tasks: [segue-mixer](https://github.com/clean09/segue-mixer) (the same idea for your own files) and [loopscope](https://github.com/clean09/loopscope) (music visuals, one small file per effect).

## License

[MIT](LICENSE)
