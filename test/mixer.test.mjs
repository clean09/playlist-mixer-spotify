import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { joined } from "../tools/build.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const built = read("playlistMixer.js");

test("playlistMixer.js ist gültiges JavaScript", () => {
  new vm.Script(built, { filename: "playlistMixer.js" });
});

test("playlistMixer.js passt zu src/", () => {
  assert.ok(built === joined(), "bitte `npm run build` ausführen");
});

test("keine lokalen Zusatzdienste in den ausgelieferten Dateien", () => {
  const banned = [/8790/, /8791/, /8792/, /yt-dlp/i, /youtube/i, /\bMIX_NET\s*=/];
  const shipped = ["playlistMixer.js", "install.ps1", "uninstall.ps1", "CustomApps/playlist-mixer/index.js",
    ...fs.readdirSync(path.join(ROOT, "src")).map((f) => "src/" + f)];
  for (const file of shipped) for (const re of banned) assert.doesNotMatch(read(file), re, `${file}: ${re}`);
});

test("Formular-Beschriftungen sind mit ihren Feldern verbunden", () => {
  for (const file of ["src/60-mix-ansicht.js", "src/70-oberflaeche.js"]) {
    const html = read(file);
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, attrs] of html.matchAll(/<label\b([^>]*)>/g)) {
      const target = attrs.match(/\bfor="([^"]+)"/)?.[1];
      if (target) {
        assert.ok(ids.has(target), `${file}: label for="${target}" ohne Feld mit dieser id`);
      } else {
        // Gruppen-Überschrift: braucht eine id, auf die aria-labelledby der Gruppe zeigt
        const id = attrs.match(/\bid="([^"]+)"/)?.[1];
        assert.ok(id && html.includes(`aria-labelledby="${id}"`), `${file}: label ohne for: <label${attrs}>`);
      }
    }
  }
  const mix = read("src/60-mix-ansicht.js");
  for (const attr of ["data-play-sugg", "data-pplay"]) {
    assert.match(mix, new RegExp(`<button[^>]*${attr}="[^"]*"[^>]*aria-label="Anhören"`), `${attr} ohne aria-label`);
  }
});

// Lädt den Teil der Erweiterung bis einschließlich Planer (alles vor dem Schreiben der Playlists)
// in eine eigene Umgebung mit nachgebautem Spotify.
async function loadPlanner() {
  const marker = built.indexOf("Playlist anlegen und Übergänge schreiben");
  assert.ok(marker > 0, "Abschnitts-Überschrift nicht gefunden");
  const cut = built.lastIndexOf("  // ------", marker);
  const code = built.slice(0, cut) + "\n  globalThis.__planner = { buildAnalysis, planPair, songKey, KIND };\n})();";
  const empty = async () => null;
  const Spicetify = {
    Player: {}, PopupModal: {}, Topbar: {}, GraphQL: { Definitions: {} },
    Platform: {
      PlaylistAPI: {},
      PlaylistMixingAPI: new Proxy({}, { get: () => empty }),
    },
  };
  const ctx = vm.createContext({
    window: { Spicetify }, Spicetify, console: { log() {}, warn() {}, error() {} },
    localStorage: { getItem: () => null, setItem() {} },
    setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {},
  });
  vm.runInContext(code, ctx);
  assert.ok(ctx.__planner, "Planer wurde nicht geladen");
  return ctx.__planner;
}

test("Song-Schlüssel behalten Titelanfänge, Klammerwörter und Bindestriche", async () => {
  const { songKey } = await loadPlanner();
  const key = (name) => songKey({ name, artists: [{ name: "Test Artist" }] });
  for (const [a, b] of [
    ["(First Intro) Sunrise", "(Other Intro) Sunset"],
    ["[Opening]", "[Closing]"],
    ["Non-Stop", "Non-Violent"],
    ["Theme (Early) Continues", "Theme (Late) Continues"],
  ]) {
    assert.notEqual(key(a), key(b), `${a} / ${b}`);
  }
});

test("Song-Schlüssel ignorieren Versionssuffixe, nicht den Künstler", async () => {
  const { songKey } = await loadPlanner();
  const key = (name, artist = "Test Artist") => songKey({ name, artists: [{ name: artist }] });
  for (const title of [
    "Hello - Remastered 2011",
    "Hello (Live)",
    "Hello [Live]",
    "Hello (Live) - Remastered 2011",
    "Hello (Live) [Remastered 2011]",
  ]) {
    assert.equal(key(title), key("Hello"), title);
  }
  assert.equal(key("[Opening] (Live) - Remastered"), key("[Opening]"));
  assert.notEqual(key("[Opening] (Live) - Remastered"), key(""));
  assert.notEqual(key("Hello"), key("Hello", "Other Artist"));
});

// künstliches Lied: gleichmäßiges Raster, ruhiges Intro und Outro, kein Gesang
function song(planner, name, bpm, dur = 200) {
  const { buildAnalysis, KIND } = planner;
  const beat = 60 / bpm, beats = [];
  for (let i = 0; i * beat < dur - 1; i++) beats.push({ time: i * beat, value: (i % 4) + 1 });
  const n = Math.round(dur / 0.02);
  const wave = (level) => Array.from({ length: n }, (_, i) => {
    const t = i * 0.02;
    return level * (t < 20 || t > dur - 30 ? 0.4 : 1);
  });
  const track = { uri: "spotify:track:" + name, name, duration: dur, feat: { energy: 0.6, bpm } };
  track.ana = buildAnalysis(track, {
    [KIND.BEATS]: { beats },
    [KIND.ATTR]: { bpm, key: { camelotKey: { value: "8A" } } },
    [KIND.WAVE]: { sampleWindowSizeMs: 20, lows: wave(0.7), mids: wave(0.6), highs: wave(0.5) },
  });
  assert.ok(track.ana.ok, "künstliche Analyse unbrauchbar");
  return track;
}

test("zwei tempogleiche Lieder: Übergang im Takt", async () => {
  const planner = await loadPlanner();
  const a = song(planner, "a", 120), b = song(planner, "b", 120);
  const p = await planner.planPair(a, b);
  assert.equal(p.beat, true);
  assert.ok(p.cand, "kein Kandidat gefunden");
  assert.ok([4, 8, 16, 32].includes(p.cand.bars), "Länge in Takten: " + p.cand.bars);
  assert.ok(Math.abs(p.cand.D - p.cand.bars * a.ana.barLen) < 1e-6);
});

test("stark verschiedene Tempi: Übergang ohne Takt", async () => {
  const planner = await loadPlanner();
  const p = await planner.planPair(song(planner, "a", 90), song(planner, "b", 140));
  assert.equal(p.beat, false);
  assert.ok(p.cand, "kein Kandidat gefunden");
  assert.ok(p.cand.D <= 8, "Sekunden: " + p.cand.D);
});
