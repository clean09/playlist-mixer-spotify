# Playlist Mixer — Spicetify extension

Playlist Mixer does not change Spotify's appearance. Look for it in these places:

- **Left sidebar:** the "Playlist Mixer" page has three tabs: "New playlist", "Existing playlist", and "New songs".
- **Playlist pages:** the Mixer button next to Shuffle opens the playlist in the Mixer.
- **Right-click a playlist → "Playlist Mixer":** improve transitions, reorder and mix, add matching songs, or suggest new songs from the artists and stop watching them later.
- **Right-click an artist or song:** create a new playlist based on it.
- **Top-right button:** opens the Mixer. The number shows how many new songs it found.
- **Spotify's Mix view:** "Improve with Mixer", next to "Mix", replaces all automatic transitions without changing the track order or your own transitions. The ✨ button on a transition row recalculates just that transition; click again for another version.

## Add or remove individual songs

In "Existing playlist", start typing a song or artist to see results. Expand an artist to see their popular songs. Clicking a song inserts it immediately at the position with the best transitions. Only the two affected transitions are recalculated. Click ✕ twice to remove a song and recalculate the transition between its neighbors.

"Suggest matching songs" has three modes: "Similar to the playlist", "New artists, same style", and "Other languages/countries, same style". The last mode identifies the genre, searches in other languages, and checks where the artists are from. "Other suggestions" shows a different set without repeating tracks.

**Music videos and transitions.** If Spotify plays the music video, the song starts at 0:00 and neither the transition nor its preview works. The Mixer temporarily turns off "Music videos" under "Settings → Videos and Canvas" when a mixed playlist is open or playing. It restores the setting afterward, unless you had already turned music videos off.

## Installation

You need Windows and the Spotify desktop app from spotify.com, not the Microsoft Store. Open Spotify and sign in at least once. Mixed playlists require Spotify Premium.

1. Extract the ZIP (right-click it and choose **Extract all**).
2. Double-click `Install.cmd` and follow the prompts. If Spicetify is missing, the script asks whether to install it. Spotify then restarts.

To remove the Mixer, run `Uninstall.cmd`. To restore Spotify without any Spicetify changes, run `spicetify restore`.

## Create a mixed playlist

1. Enter a "Theme", for example "autumn", and optionally artists or songs as examples. Pick suggestions as you type.
2. Set "Balance" between songs common in playlists for the theme and songs that fit your example artists. The artist side uses radio, top songs, related artists, and audio features for mood. On each example artist's chip, choose how many songs to include (3–20). "Max. per artist" limits the other artists; "Number of songs" sets the playlist length.
3. Review the suggestions: ▶ previews, ✓ keeps, and ✕ rejects a song. Use "Replace rejected" for replacements.
4. Start the mix. It takes around 10–60 seconds depending on "Thoroughness". The Mixer compares hundreds of options per pair using:
   - Spotify's vocal detection, to avoid overlapping voices, cutting a sentence, or starting halfway through one.
   - Spotify's beat and phrase grid, bass overlap, Camelot key, and the energy curve.
   - Transition points listeners used in their mixes for the same songs.
   - Your preferred "Transition length".

   The Mixer then orders the songs to improve the mix as a whole. Options include echo or reverb exits, 8-bar phrase loops, a late loop that lets the song continue first, a loop build from 16 to 2 beats, and a chorus loop over the next song's intro. Special transitions marked ✦ include a drop landing, an echo cut, a reverb exit, and separate bass/mid swaps.

   With vocal-aware volume (♪), a track that is singing alone briefly gets louder and the other quieter, where this improves the mix without overlapping voices. Plain volume fades are used when nothing else fits better.

   "Extremely thorough" evaluates full transitions, including loops and drops, while searching for an order for three minutes. Under "Tempo (BPM)", "On beat as often as possible" chooses and orders songs so that most transitions are on beat; Spotify can beat-match up to about an 8% tempo difference. You can adjust the preset, length, effect, and loop for each transition. Similar tempos allow more long, beat-matched transitions.
5. Choose "Create playlist with mix". Spotify saves the transitions as "Custom"; you can keep editing them in the Mix editor.

## Reorder and mix an existing playlist

Open "Existing playlist" and choose one of your playlists (up to 150 songs). The Mixer shows which transitions are yours, which were written by the extension, which are automatic, and which are broken.

- 📌 keeps the song in its position.
- 🔗 keeps two songs together and leaves their transition as is. Your own transitions are preselected.
- ✕ removes a song. Use search or "Suggest matching songs" to add songs.
- Under "Result", "Keep the order, only improve transitions" replaces automatic or broken transitions; new songs go in the position with the best transition. The alternatives are "Reorder and mix" and "Reordered as a new playlist".
- The Mixer reads back every written transition and tries again if necessary.
- "Restore previous state" restores the order, additions/removals, and your old transitions.

## Watch for new songs

In "Existing playlist", open "New songs from the artists". Choose "Suggest" or "Add automatically". While Spotify is running, the Mixer checks every six hours for new releases from artists in the playlist and checks whether they fit the sound. Suggestions appear in "New songs"; ✓ adds a song in the position with suitable transitions.

## Get artist suggestions

When creating a playlist, open "Suggest" and choose "All that match", "New artists only", or "From my taste" (based on followed artists and your playlists). Select an artist to add them as an example.

## Visualizer

Click the bar-chart button at the bottom right of the playback bar. The visualizer runs in the content area, leaving the playback bar, volume, and sidebar usable. "Window" fills the Spotify window and leaves the taskbar visible; "Full screen" fills the display.

- Visuals respond to bass, mids, treble, beats, downbeats, vocals, song sections such as drops, and keywords and mood in the lyrics.
- Lyrics are highlighted like in Spotify. The current line is bright, upcoming lines are dimmed, and words fill in when syllable timing is available. Adjust "Lyrics sync" in 0.1-second steps if needed.
- Colors use the mood, theme, and cover art. The theme can come from the song or playlist name, for example "autumn mix". The cover appears next to the title.
- Title animations react to the song: falling letters for rain or tears, flickering letters for fire, pulsating letters for love, decoding for night or numbers, and floating letters for sky or stars. Other songs get their own animation.
- Styles include "Chrome sculpture" (a song-specific shape over a reflective floor, a frequency ring, and a bass trace), Neon, Lava, "Rain on the window" (up to 4K), "Ember waves", "Fire", "Retro equalizer", and "3D rooms". "Auto" chooses based on the cover and song, subject to the style rules below.
- The visualizer's playback bar has play/pause, previous/next, shuffle, repeat, like, volume, a seek bar with song sections and mix transitions (dashes mark Spotify's automatic transitions), and "Up next" (select a track to skip to it).
- "✦ Transition" improves the transition to the next song in your own playlists. Click again for another version.
- "Options" expands or collapses the controls for styles, modes, scenes, themes, lyrics, window, and full screen.
- Modes are "Full", "Calm" (slow motion, coordinated colors, and no flashes), and "Bottom bar" (a narrow band above the playback bar).

## Learn from existing transitions

"Learn from mixes" reads your own and saved mixed playlists in your library. It remembers which presets, lengths, EQ/filter curves, and start points people used at different keys, tempos, and energy levels. The Mixer then bases new transitions on similar existing ones.

- Your mixes count twice. Transitions you adjust in Spotify's Mix editor after creation count three times.
- More mixed playlists in the library give the Mixer more examples. Turn on "public mixes too" to look for more.
- After adjusting a mix in Spotify's editor, click "Learn from mixes" again.

## Visualizer: newer features

- Shortly before a mix transition, "→ Next track" shows its name and a countdown. The two tracks' music, colors, and styles blend during the transition; only then does the visualizer render both.
- "Change style at drops" is on by default and applies only to "Style · Auto". The style can crossfade at a drop or chorus, no sooner than 30 seconds after the last switch.
- New options include "Cover mosaic" (cover art tiles that spread on beats), Lava with depth, "Ember waves" in cover colors, and four Neon variants (tubes, laser grid, signs, and circles). "Neon · Auto" picks a variant for each song. Select "Chrome sculpture" and "3D rooms" manually; Auto never chooses them.
- Effects include flashes at drops, sparks on downbeats in Neon, "Ember waves", and "Fire", and color changes across song sections in Neon.
- Shortcuts are inactive while a text input or menu has focus: Space toggles playback, ←/→ seek back/forward 10 seconds, ↑/↓ control volume, S selects the next style, L toggles lyrics, F toggles full screen, M changes mode, ? shows shortcuts, and Esc closes.
- The cover at lower left pulses with the beat and tilts toward the cursor. The system's reduced-motion setting turns off those effects, sparks, and streaks.

## Visualizer: themes

Each theme mixes its palette with the cover colors, offers a pool of flat styles, and adds a layer of effects:

| Theme | Effects |
| --- | --- |
| "Autumn" | Falling leaves and gusts at drops |
| "Winter" | Snow with depth blur and frost at the edges |
| "Summer" | Sun reflections and shimmer |
| "Spring" | Petals rise on beats |
| "Night" | Stars, shimmer on highs, and a shooting star at drops |
| "Rain" | Rain streaks |
| "Party" | Laser fans and a strobe on downbeats |
| "Love" | Soft bokeh hearts |
| "Chill" | Dust and bokeh |
| "Sea" | Wave lights and bubbles |
| "City" | Passing lights and neon bokeh |
| "Forest" | Fireflies and fog |
| "Space" | Nebulae, stars, and a ringed planet |
| "Rage & fire" | Glowing sparks |
| "Retro 80s" | Scanlines and a striped sun |

"Theme · Auto" uses the playlist name most heavily, then the title, artist genres, album, and lyrics. The effects layer crossfades during a mix transition. Choose a theme manually to override Auto. "Theme effects" toggles the effects layer and saves the setting.

## Visualizer: newer styles (light, signal, journey)

The style menu groups options under "Neon", "Mood", "Light & particles", "Signal", "Journey", and "Experimental". These seven styles take inspiration from VZX Player and use separately written shaders:

| Style | Group | What you see |
| --- | --- | --- |
| "Star whirl" | Light & particles | Glowing particles spiral around a bright core that blooms with the bass. |
| "Light storm" | Light & particles | Streaks shoot out from the center, with flashes on strong hits. |
| "Star network" | Light & particles | Drifting lights connect with fine lines, and each point responds to a different frequency band. |
| "Ring oscilloscope" | Signal | The spectrum forms a glowing ring, with a trail of the last few seconds of bass inside it. |
| "Spectrum" | Signal | Bright-tipped bars reflect at the bottom, with bass in the middle. |
| "Neon tunnel" | Journey | Fly through rings of light as each beat travels into the tunnel. |
| "Horizon" | Journey | A sun above a light grid with mountains shaped by the spectrum. |

Auto adds "Light storm" and "Neon tunnel" for high-energy music, "Spectrum" and "Ring oscilloscope" for danceable tracks, and "Star whirl" and "Star network" otherwise. "Horizon" can appear for the Retro, "City", and "Night" themes.

## Visualizer: dream style

"Dream" uses a small neural network (8 neurons wide, 3 layers) to draw flowing, marbled shapes in the cover colors. The weights come from the song and drift slowly, giving each track a different look. It requires no training or download.

## Visualizer: rate styles and switch on a timer

- Use `+` or `−` to see the current style more or less often. `−` immediately switches styles. After three `−` ratings, Auto no longer picks that style, but you can still select it manually.
- Press `T` to cycle timed style switching: off, 2, 5, or 10 minutes. This applies only to "Style · Auto".

## After a Spotify update

Run `Install.cmd` again, or run `spicetify backup apply` in PowerShell. Because the Mixer uses Spotify's internal interfaces, the extension may need an update before it works again.
