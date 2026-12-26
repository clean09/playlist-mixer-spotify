# Contributing to Playlist Mixer for Spotify

Thanks for helping! Bug reports, small fixes, tests and documentation are all welcome. Good places to start are the issues labelled [good first issue](https://github.com/clean09/playlist-mixer-spotify/labels/good%20first%20issue) and [help wanted](https://github.com/clean09/playlist-mixer-spotify/labels/help%20wanted).

## Rules in short

- **No downloading or recording of songs, no blocking or skipping of ads, and no code that needs your Spotify password, tokens or API keys.** Pull requests like that will be closed.
- Do not add local helper services or tools such as yt-dlp. The test `keine lokalen Zusatzdienste` fails if they appear in the shipped files.
- Do not commit music, cover art or other copyrighted material. Use made-up data in tests.
- The extension is unofficial and uses internal Spotify interfaces. Do not describe it as made or approved by Spotify.

## Set up

You need [Node.js](https://nodejs.org/) 22.2 or newer. There are no dependencies to install.

```bash
git clone https://github.com/clean09/playlist-mixer-spotify.git
cd playlist-mixer-spotify
node --version     # v22.2 or newer
npm test           # all tests should pass
```

You do not need Spotify to work on the planner, the tests or the documentation. To try a change inside Spotify you need Windows, the desktop version of Spotify from spotify.com, Premium, and [Spicetify](https://spicetify.app).

## Where things are

| Path | What is inside |
| --- | --- |
| `src/*.js` | The extension. These files are slices of one big function and are joined in file name order. **Edit these.** |
| `playlistMixer.js` | Built file made from `src/`. Do not edit it by hand; run `npm run build`. |
| `CustomApps/playlist-mixer/` | The "Playlist Mixer" page in Spotify's sidebar |
| `tools/build.mjs`, `tools/package.mjs` | Build script and release ZIP script |
| `test/mixer.test.mjs` | Tests (`node --test`) |
| `install.ps1`, `uninstall.ps1`, `*.cmd` | Windows installer scripts |
| `docs/GUIDE.md` | User guide |

## Build and test

```bash
npm run build     # src/*.js -> playlistMixer.js
npm test          # syntax, build is up to date, planner tests with made-up songs
npm run package   # dist/Playlist-Mixer.zip (dist/ is ignored by git)
```

If you change anything in `src/`, run `npm run build` and commit the new `playlistMixer.js` as well. The test "playlistMixer.js passt zu src/" fails when they differ.

To test a change in Spotify: build, package, unpack the ZIP and run `Install.cmd`.

## Pull requests

- One fix or feature per pull request. Link the issue it solves ("Fixes #12").
- Add or update a test when the change can be tested without Spotify (see `test/mixer.test.mjs` for how synthetic songs are created).
- `npm test` must pass. GitHub runs it on Linux and Windows.
- Describe what you changed and how you checked it. For visible changes, add a screenshot.
- The app is in English. Write user-facing texts, new code comments and the pull request in English. Many older code comments are still in German; you don't need to translate them.
- Never look for one of Spotify's own buttons by its English label only. Spotify translates them. Use `spotifyLabels()` in `src/60-mix-ansicht.js`.
- Line endings are set in `.gitattributes` (LF, except `.cmd` and `.ps1`, which use CRLF). Do not change them.

## Using AI tools

You may use AI tools such as Claude, Copilot or ChatGPT. Please say so in the pull request description. You are responsible for the result: you must understand the code, have run it or the tests, and be sure that nothing in it is copied from a source that does not allow it.

## Reporting bugs

Open an issue with your Spotify version, Spicetify version, what you clicked, what you expected and what happened. Add the console output if you can (Spotify developer tools, Console tab). Do not post tokens, account details or private playlist contents.

By contributing you agree that your contribution is licensed under the MIT License.
