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
async function loadPlanner({ runTimers = false } = {}) {
  const marker = built.indexOf("Playlist anlegen und Übergänge schreiben");
  assert.ok(marker > 0, "Abschnitts-Überschrift nicht gefunden");
  const cut = built.lastIndexOf("  // ------", marker);
  const code = built.slice(0, cut) + "\n  globalThis.__planner = { buildAnalysis, planPair, optimizeMix, arcCost, songKey, shapeVolume, curveAt, KIND, pbFields, bytes: (...values) => new Uint8Array(values) };\n})();";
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
    setTimeout: runTimers ? setTimeout : () => 0,
    clearTimeout: runTimers ? clearTimeout : () => {},
    setInterval: () => 0, clearInterval() {},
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

// Synthetic feature metadata only: zero seconds skips the randomized search phase.
test("optimizeMix preserves every track, ordered blocks and pinned positions", async () => {
  const { optimizeMix } = await loadPlanner({ runTimers: true });
  const tracks = [0.2, 0.9, 0.3, 0.8, 0.5, 0.6].map((energy, id) => ({
    id, artists: [{ name: "artist" + id }], feat: { energy },
  }));
  const out = await optimizeMix(tracks, 0, undefined, {
    blocks: [[0, 1], [2], [3], [4], [5]],
    pinned: new Map([[5, 0]]),
  });
  const ids = Array.from(out, (t) => t.id);
  assert.deepEqual([...ids].sort((a, b) => a - b), tracks.map((t) => t.id));
  assert.equal(ids[0], 5);
  assert.equal(ids.indexOf(1), ids.indexOf(0) + 1);
});

test("optimizeMix respects a block whose order differs from the input", async () => {
  const { optimizeMix } = await loadPlanner({ runTimers: true });
  const tracks = [0.2, 0.9, 0.3, 0.8, 0.5, 0.6].map((energy, id) => ({
    id, artists: [{ name: "artist" + id }], feat: { energy },
  }));
  const out = await optimizeMix(tracks, 0, undefined, {
    blocks: [[0], [3, 1], [2], [4], [5]],
    pinned: new Map([[5, 0]]),
  });
  const ids = Array.from(out, (t) => t.id);
  assert.deepEqual([...ids].sort((a, b) => a - b), tracks.map((t) => t.id));
  assert.equal(ids[0], 5);
  assert.equal(ids.indexOf(1), ids.indexOf(3) + 1);
});

test("optimizeMix separates same-artist tracks when all other costs tie", async () => {
  const { optimizeMix, arcCost } = await loadPlanner({ runTimers: true });
  const tracks = ["same", "same", "other"].map((name, id) => ({
    id, artists: [{ name }], feat: { energy: 0.5 },
  }));
  const [a, b, c] = tracks;
  // Equal energies isolate the penalty for an adjacent pair by the same artist.
  assert.equal(arcCost([a, b, c]), arcCost([a, c, b]) + 1.5);
  const out = await optimizeMix(tracks, 0);
  const ids = Array.from(out, (t) => t.id);
  assert.deepEqual([...ids].sort((a, b) => a - b), [0, 1, 2]);
  assert.equal(ids[1], 2);
});

// künstliches Lied: gleichmäßiges Raster, ruhiges Intro und Outro, kein Gesang
function song(planner, name, bpm, dur = 200, extra = {}) {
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
    ...extra,
  });
  assert.ok(track.ana.ok, "künstliche Analyse unbrauchbar");
  return track;
}

test("truncated vocal and transition blocks do not abort track analysis", async () => {
  const planner = await loadPlanner();
  const { bytes, KIND } = planner;
  const track = song(planner, "truncated", 120, 200, {
    [KIND.VOCALS]: bytes(0x0d, 0x00),
    [KIND.POINTS]: bytes(0x0a, 0x02, 0x0d, 0x00),
  });
  assert.ok(track.ana.ok);
  assert.ok(!track.ana.hasVoc);
  assert.ok(track.ana.voc.every((v) => v === 0));
  assert.equal(track.ana.points.length, 0);
});

test("complete protobuf fields survive an incomplete final field", async () => {
  const { pbFields, bytes } = await loadPlanner();
  const values = (data) => Array.from(pbFields(data), ({ f, v }) => [f, v]);
  for (const tail of [
    [0x80], // unterminated key
    [0x10, 0x80], // unterminated varint value
    [0x11, 0x00], // truncated fixed64
    [0x15, 0x00], // truncated fixed32
    [0x12, 0x80], // unterminated length
    [0x12, 0x03, 0x00], // truncated payload
  ]) {
    assert.deepEqual(values(bytes(0x08, 0x96, 0x01, ...tail)), [[1, 150]], String(tail));
  }
  // Backing buffer contains more bytes than this view: they are not part of the field.
  assert.deepEqual(values(bytes(0x0d, 0x00, 0x00, 0x00, 0x00).subarray(0, 2)), []);
});

test("valid vocal and transition metadata stays usable", async () => {
  const planner = await loadPlanner();
  const { bytes, KIND, pbFields } = planner;
  assert.deepEqual(Array.from(pbFields(bytes(0x08, 0x96, 0x01)), ({ f, v }) => [f, v]), [[1, 150]]);
  const fixed = bytes(0x09, 0, 0, 0, 0, 0, 0, 0xf0, 0x3f, 0x15, 0, 0, 0, 0x40);
  assert.deepEqual(Array.from(pbFields(fixed), ({ f, v }) => [f, v]), [[1, 1], [2, 2]]);
  const track = song(planner, "valid", 120, 200, {
    [KIND.VOCALS]: bytes(0x08, 0x64, 0x20, 0x0a, 0x2a, 0x02, 50, 100),
    [KIND.POINTS]: bytes(0x0a, 0x06, 0x08, 1, 0x10, 100, 0x18, 2),
  });
  assert.ok(track.ana.hasVoc);
  assert.ok(track.ana.voc.some((v) => v > 0));
  assert.deepEqual(Array.from(track.ana.points, ({ type, t, w }) => [type, t, w]), [[1, 0.1, 2]]);
});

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

function vocalTransition(shapeVolume, { singing = true, incomingEnd = 1 } = {}) {
  const fade = (from, to) => ({
    curves: [{ start: 0, end: 1, points: [{ x: 0, y: from }, { x: 1, y: to }] }],
  });
  const a = { barLen: 2, voc: new Float32Array(301) };
  const b = { barLen: 2, voc: new Float32Array(201) };
  if (singing) a.voc.fill(1, 140, 241); // Gesang von 14 bis 24 s, bei 0,1 s pro Probe
  return shapeVolume(fade(1, 0), fade(0, incomingEnd), { D: 20, sA: 10, sB: 0, speedB: 1 }, a, b);
}

test("beim Sologesang wird das ausblendende Lied lauter und das andere leiser", async () => {
  const { shapeVolume, curveAt } = await loadPlanner();
  const result = vocalTransition(shapeVolume);
  assert.equal(result.count, 1);
  // Bei einem Viertel der Überblendung läge die Vorlage bei 0,75 bzw. 0,25.
  assert.ok(Math.abs(curveAt(result.out, 0.25) - 0.90) < 0.01);
  const incoming = curveAt(result.in, 0.25);
  assert.ok(incoming > 0 && incoming < 0.25);
  for (const curve of [result.out, result.in]) {
    for (const segment of curve.curves) {
      for (const { y } of segment.points) assert.ok(y >= 0 && y <= 1, `Lautstärke: ${y}`);
    }
  }
});

test("ohne Gesang wird die Lautstärkekurve nicht angepasst", async () => {
  const { shapeVolume } = await loadPlanner();
  assert.equal(vocalTransition(shapeVolume, { singing: false }), null);
});

test("eine unbekannte Lautstärkeskala wird auch bei Gesang nicht angepasst", async () => {
  const { shapeVolume } = await loadPlanner();
  assert.equal(vocalTransition(shapeVolume, { incomingEnd: 2 }), null);
});

test("lyric events only match whole words and long-keyword prefixes", () => {
  const ctx = vm.createContext({});
  vm.runInContext(read("src/80-viz-kern.js") + "\nglobalThis.ev = lyricEvents;", ctx);
  const ev = (line) => JSON.parse(JSON.stringify(ctx.ev(line)));
  assert.deepEqual(ev("I heard your voice"), { fx: [], mood: 0 });
  assert.deepEqual(ev("Waiting for the train"), { fx: [], mood: 0 });
  assert.deepEqual(ev("I'm totally yours"), { fx: [], mood: 0 });
  assert.deepEqual(ev("One shot"), { fx: ["flash"], mood: 0 });
  assert.deepEqual(ev("ice and rain"), { fx: ["cool"], mood: 0 });
  assert.deepEqual(ev("my heart is on fire"), { fx: ["warm"], mood: 0 });
  assert.deepEqual(ev("tears and Sonnenschein"), { fx: ["cool", "warm"], mood: 0 });
  assert.deepEqual(ev("Counting stars"), { fx: ["sky"], mood: 0 });
  assert.deepEqual(ev("We keep burning"), { fx: ["warm"], mood: 0 });
  assert.deepEqual(ev("Ich muss weinen"), { fx: ["cool"], mood: 0 });
  assert.deepEqual(ev("I'm flying"), { fx: ["sky"], mood: 0 });
  assert.deepEqual(ev("Wir lachen"), { fx: [], mood: 0.5 });
  assert.deepEqual(ev("start the hotel"), { fx: [], mood: 0 });
});
