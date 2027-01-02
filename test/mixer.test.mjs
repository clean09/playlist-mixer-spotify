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


test("track seeds preserve Spotify artists through conversion and diversity selection", () => {
  const kernel = read("src/00-kern.js");
  const gqlStart = kernel.indexOf("  function artistsFromGql(t) {");
  const gqlEnd = kernel.indexOf("\n\n  function trackFromGql", gqlStart);
  assert.ok(gqlStart >= 0 && gqlEnd > gqlStart, "production Spotify artist mapper not found");
  const gqlSandbox = {};
  vm.runInNewContext(`${kernel.slice(gqlStart, gqlEnd)}; globalThis.artistsFromGql = artistsFromGql;`, gqlSandbox);
  const artistsFromGql = gqlSandbox.artistsFromGql;
  assert.deepEqual(JSON.parse(JSON.stringify(artistsFromGql({ artists: { items: [
    { profile: { name: "Tyler, The Creator" }, uri: "spotify:artist:tyler" },
    { profile: { name: "The Weeknd" }, uri: "spotify:artist:weeknd" },
  ] } }))), [
    { name: "Tyler, The Creator", uri: "spotify:artist:tyler" },
    { name: "The Weeknd", uri: "spotify:artist:weeknd" },
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(artistsFromGql({ artists: { items: [] }, firstArtist: { items: [{ profile: { name: "Fallback Artist" }, uri: "spotify:artist:fallback" }] } }))), [
    { name: "Fallback Artist", uri: "spotify:artist:fallback" },
  ]);
  assert.deepEqual(Array.from(artistsFromGql({})), []);

  const suggestion = read("src/20-vorschlaege.js");
  const helperStart = suggestion.indexOf("  const MAX_PER_ARTIST = 3;");
  const helperEnd = suggestion.indexOf("\n\n  async function collectCandidates", helperStart);
  const pickStart = suggestion.indexOf("  function pickDiverse(");
  const pickEnd = suggestion.length;
  assert.ok(helperStart >= 0 && helperEnd > helperStart && pickStart > helperEnd && pickEnd > pickStart, "production seed/diversity helpers not found");
  const sandbox = {};
  vm.runInNewContext(`${suggestion.slice(helperStart, helperEnd)}\n${suggestion.slice(pickStart, pickEnd)}; globalThis.helpers = { seedTrackToTrack, seedTrackArtists, pickDiverse };`, sandbox);
  const { seedTrackToTrack, seedTrackArtists, pickDiverse } = sandbox.helpers;

  const seed = { type: "track", uri: "spotify:track:seed", id: "seed", name: "Seed", sub: "Tyler, The Creator, The Weeknd", artists: [
    { name: "Tyler, The Creator", uri: "spotify:artist:tyler" },
    { name: "The Weeknd", uri: "spotify:artist:weeknd" },
  ] };
  const track = JSON.parse(JSON.stringify(seedTrackToTrack(seed)));
  assert.deepEqual(track.artists, seed.artists);
  assert.deepEqual(Array.from(seedTrackArtists(seed)), ["Tyler, The Creator", "The Weeknd"]);
  assert.deepEqual(JSON.parse(JSON.stringify(seedTrackToTrack({ ...seed, artists: [] }).artists)), [{ name: seed.sub }]);
  assert.deepEqual(JSON.parse(JSON.stringify(seedTrackToTrack({ ...seed, artists: undefined, sub: "" }).artists)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(seedTrackToTrack({ ...seed, artists: undefined, sub: "Old One, Old Two" }).artists)), [{ name: "Old One, Old Two" }]);

  const pick = (track, uri) => ({ track, uri });
  const candidate = pick({ artists: [{ name: "Tyler, The Creator" }] }, "spotify:track:candidate");
  const chosen = pickDiverse([candidate], 1, [{ track, uri: seed.uri }], 3, [{ name: "tyler, the creator", want: 1 }]);
  assert.equal(chosen.picked.length, 1);
  assert.equal(chosen.picked[0].uri, candidate.uri);
  assert.equal(chosen.short.length, 0);

  const limited = pickDiverse([candidate], 1, [{ track, uri: seed.uri }], 1, []);
  assert.equal(limited.picked.length, 0);

  // Issue #52: artist whose wish is already fulfilled must not get a leftover slot
  const mkTracks = (artist, count, prefix) =>
    Array.from({ length: count }, (_, i) => pick({ artists: [{ name: artist }] }, `spotify:track:${prefix}-${i}`));
  const existingA = mkTracks("Artist A", 3, "exA");
  const pool52 = [
    ...mkTracks("Artist A", 4, "a"),
    ...mkTracks("Artist B", 4, "b"),
    ...mkTracks("Artist C", 4, "c"),
  ];
  const res52 = pickDiverse(pool52, 5, existingA, 3, [
    { name: "artist a", want: 3 },
    { name: "artist b", want: 4 },
    { name: "artist c", want: 4 },
  ]);
  const countA = res52.picked.filter((c) => c.track.artists[0].name === "Artist A").length;
  const countB = res52.picked.filter((c) => c.track.artists[0].name === "Artist B").length;
  const countC = res52.picked.filter((c) => c.track.artists[0].name === "Artist C").length;
  assert.equal(countA, 0);
  assert.equal(countB + countC, 5);

  assert.match(read("src/70-oberflaeche.js"), /sub: t\.artists\.map\(\(a\) => a\.name\)\.join\(", "\), artists: t\.artists/);
  assert.match(read("src/95-start.js"), /const artists = artistsFromGql\(t\)/);
  assert.match(read("src/95-start.js"), /sub: artists\.map\(\(a\) => a\.name\)\.join\(", "\), artists,/);
});

test("shared songs count towards both artist wishes", () => {
  const pickDiverse = vm.runInNewContext(read("src/20-vorschlaege.js") + "\npickDiverse");
  const songs = (...credits) => credits.map((names) => ({
    track: { artists: [...names].map((name) => ({ name })) },
  }));
  const wishes = [{ name: "a", want: 3 }, { name: "b", want: 3 }];
  const joint = songs("AB", "AB", "AB"), solo = songs("B", "B", "B"), other = songs("C", "C", "C");
  const full = pickDiverse([...joint, ...solo, ...other], 9, [], 3, wishes);
  assert.deepEqual([...full.picked], [...joint, ...other]);
  assert.deepEqual([...full.rest], solo);
  assert.equal(full.short.length, 0);

  // With four slots the wishes shrink to two each. Both are met by the duets.
  const pool = songs("AB", "AB", "C", "D", "B", "B");
  const scaled = pickDiverse(pool, 4, [], 1, wishes);
  assert.deepEqual([...scaled.picked], pool.slice(0, 4));
  assert.equal(scaled.short.length, 0);

  const scarce = pickDiverse(songs("AB", "A", "A", "B"), 6, [], 3, wishes);
  assert.deepEqual(Array.from(scarce.short, (s) => ({ ...s })), [{ name: "b", want: 3, got: 2 }]);
  const seeded = pickDiverse(songs("AB", "A", "B", "B", "C"), 4, songs("AB"), 3, wishes);
  assert.deepEqual([...seeded.picked], songs("AB", "A", "B", "C"));
  assert.equal(seeded.short.length, 0);

  const separate = pickDiverse(songs("C", "A", "A", "A", "B", "B", "B"), 6, [], 1, wishes);
  assert.deepEqual([...separate.picked], songs("A", "A", "A", "B", "B", "B"));
});

test("replacing rejected songs keeps the wished number of songs per artist", () => {
  const review = ({ want, rejected, pool, bandFirst = false }) => {
    const handlers = {};
    const root = { querySelector: (q) => ({ scrollTop: 0, addEventListener: (_t, f) => (handlers[q] = f) }), querySelectorAll: () => [] };
    const state = { maxPerArtist: 3, rejected: new Set(), seeds: [{ type: "artist", name: "Band X", want }] };
    const ctx = vm.createContext({ console, state, root_: root, esc: String, setTimeout() {}, notify() {} });
    vm.runInContext(read("src/20-vorschlaege.js") + read("src/70-oberflaeche.js") + "\nroot = root_; globalThis.f = renderReview;", ctx);
    const c = (artist, i, accepted) => ({ track: { uri: artist + i, name: "s" + i, artists: [{ name: artist }] }, reasons: new Set(), accepted });
    state.candidates = [...Array(8)].map((_, i) => c(i < (want || 3) ? "Band X" : "Fill " + i, i, i >= rejected));
    const out = state.candidates.filter((x) => !x.accepted).map((x) => x.track.uri);
    // The rejected songs are also still in the pool, and must not come back from there.
    const others = [...Array(5)].map((_, i) => c("Other " + i, i)), band = [...Array(pool)].map((_, i) => c("Band X", 20 + i));
    state.pool = [...out.map((_, i) => c("Band X", i)), ...(bandFirst ? [...band, ...others] : [...others, ...band])];
    ctx.f();
    handlers["#pmx-more"]();
    const uris = state.candidates.map((x) => x.track.uri);
    assert.equal(uris.length, 8);
    for (const uri of out) assert.ok(!uris.includes(uri), uri + " came back");
    return uris.filter((u) => u.startsWith("Band X")).length;
  };
  assert.equal(review({ want: 8, rejected: 2, pool: 5 }), 8, "fills the wish again");
  assert.equal(review({ want: 5, rejected: 2, pool: 5 }), 5, "but not more than the wish");
  assert.equal(review({ want: 8, rejected: 4, pool: 1 }), 5, "others take the place when the pool has no more");
  assert.equal(review({ want: null, rejected: 4, pool: 5, bandFirst: true }), 3, "without a wish the maximum per artist applies");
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
    assert.match(mix, new RegExp(`<button[^>]*${attr}="[^"]*"[^>]*aria-label="Listen"`), `${attr} ohne aria-label`);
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
test("a failed request is asked again, an answer is cached", async () => {
  const kernel = read("src/00-kern.js");
  let get;
  const calls = { features: 0, artist: 0 };
  const ctx = vm.createContext({
    console: { warn() {} }, P: {},
    G: { Definitions: {}, Request: async () => { calls.artist++; return get("artist"); } },
    Spicetify: { CosmosAsync: { get: async () => { calls.features++; return get("features"); } } },
    localStorage: { getItem: () => null },
  });
  vm.runInContext(kernel.slice(kernel.indexOf("  const sleep =")) + "\nglobalThis.f = { features, artistInfo };", ctx);
  const { features, artistInfo } = ctx.f;
  const track = { id: "t1", duration: 200 };

  get = () => { throw new Error("offline"); };
  const noFeat = await features(track);
  assert.equal(noFeat.known, false);
  assert.equal(noFeat.energy, 0.5);
  assert.equal(track.feat, noFeat);
  const noArtist = await artistInfo("spotify:artist:x");
  assert.equal(noArtist.name, "");
  assert.equal(noArtist.top.length + noArtist.related.length + noArtist.releases.length, 0);

  get = (kind) => kind === "features" ? { tempo: 120, energy: 0.9 } : { data: { artistUnion: { profile: { name: "Band X" } } } };
  for (let i = 0; i < 2; i++) {
    const feat = await features(track);
    assert.equal(feat.bpm, 120);
    assert.equal(feat.energy, 0.9);
    assert.equal((await artistInfo("spotify:artist:x")).name, "Band X");
  }
  assert.deepEqual(calls, { features: 2, artist: 2 });

  // Songs without audio features: "not found" is an answer and is not asked again.
  for (const [id, answer] of [
    ["t2", () => null],
    ["t3", () => { throw new Error("HTTP 404"); }],
    ["t4", () => { throw Object.assign(new Error("Not found"), { status: 404 }); }],
  ]) {
    get = answer;
    const before = calls.features;
    assert.equal((await features({ id })).known, false);
    assert.equal((await features({ id })).known, false);
    assert.equal(calls.features, before + 1, id);
  }
});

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

test("failed track analysis is retried instead of being cached as empty", async () => {
  const source = read("src/30-mix.js");
  const start = source.indexOf("  async function analyzeTracks(");
  const end = source.indexOf("\n\n  // ---------------------------------------------------------------------------\n  // Bewertung eines Übergangs", start);
  assert.ok(start >= 0 && end > start, "analyzeTracks implementation not found");
  const calls = [];
  const ctx = vm.createContext({
    MIX: { _metadataExtensionsAPI: { fetch: async (...args) => {
      calls.push(args);
      return calls.length === 1 ? null : { "spotify:track:retry": { ok: true } };
    } } },
    KIND: { BEATS: 1, VOCALS: 2, ATTR: 3, WAVE: 4, POINTS: 5 },
    buildAnalysis: (_track, data) => ({ data, ok: Boolean(data) }),
    safe: async (fn) => { try { return await fn(); } catch { return null; } },
    sleep: () => new Promise(() => {}),
  });
  vm.runInContext(`const anaCache = new Map();\n${source.slice(start, end)}\nglobalThis.run = analyzeTracks;`, ctx);
  const track = { uri: "spotify:track:retry" };
  await ctx.run([track]);
  assert.equal(calls.length, 1);
  assert.equal(track.ana, undefined, "failed request must not poison the cache");
  await ctx.run([track]);
  assert.equal(calls.length, 2, "the next analysis must retry the failed request");
  assert.deepEqual(track.ana, { data: { ok: true }, ok: true });
});

test("choosing another preset updates the note, the effect and the volume curve", async () => {
  let change;
  const stub = { addEventListener() {} };
  const select = { addEventListener: (_t, f) => (change = f) };
  const box = { dataset: { tr: "0" }, querySelector: (q) => (q === "select[data-preset]" ? select : null), querySelectorAll: () => [] };
  const root = { querySelector: () => stub, querySelectorAll: (q) => (q === ".tr[data-tr]" ? [box] : []) };
  const ctx = vm.createContext({
    console, root_: root, esc: String, fmtTime: String, safe: async () => null, store: () => null, setTimeout() {},
    P: {}, MIX: {}, KEY_NAMES: [], clone: (o) => JSON.parse(JSON.stringify(o)),
    state: { mode: "new", src: null, missing: 0 },
  });
  // The curve itself has its own tests; here it only has to show which preset and songs it was made for.
  vm.runInContext(read("src/30-mix.js") + read("src/70-oberflaeche.js") + `
    root = root_;
    const styles = [];
    volumeStyleFor = (id) => new Promise((resolve) => styles.push(() => resolve({ fadeOutCurves: id, fadeInCurves: id })));
    shapeVolume = (out, inn, _cand, A, B) => ({ out: { id: out, song: A.name }, in: { id: inn, song: B.name }, count: 1 });
    globalThis.f = { renderMix, compose, styles };`, ctx);
  const old = { curves: [{ points: [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }], start: 0, end: 1 }] };
  const p = {
    presetId: 15, presetObj: null, beat: false, quality: 80, fxId: 0, planFx: 11, loopStyle: 0,
    tmpl: { overlap: {} }, cand: { sA: 100, sB: 0, D: 6, bars: 6, both: 0, vo: 0, cutA: 0 },
    vol: { out: old, in: old, count: 1 }, special: "✦ Echo-Schnitt",
  };
  ctx.state.ordered = [{ name: "A", artists: [], ana: { name: "A" } }, { name: "B", artists: [], ana: { name: "B" } }];
  ctx.state.plan = [p];
  ctx.f.renderMix();
  const pick = async (value) => { const done = change({ target: { value } }); ctx.f.styles.splice(0).forEach((f) => f()); await done; };
  const curves = () => { const { volumeOutCurveOverride: out, volumeInCurveOverride: inn } = ctx.f.compose(p).preset; return JSON.parse(JSON.stringify([out ?? null, inn ?? null])); };

  await pick("1"); // Ausblende
  assert.equal(p.presetId, 1);
  assert.equal(p.userPreset, true);
  assert.equal(p.special, "");
  assert.equal(p.fxId, 11, "the planned effect is back, because this preset brings no echo");
  assert.deepEqual(curves(), [{ id: 1, song: "A" }, { id: 1, song: "B" }]);

  await pick("11"); // hard cut: the planner never changes its curve
  assert.equal(ctx.f.compose(p).preset.id, 11);
  assert.deepEqual(curves(), [null, null]);

  await pick("12"); // hard cut with its own reverb
  assert.match(p.special, /Reverb exit/);
  assert.equal(p.fxId, 0);

  p.userFx = true;
  p.fxId = 5;
  await pick("6");
  assert.equal(p.fxId, 5, "an effect chosen by the user stays");

  // Two quick choices: the late answer for the first one must not win.
  const first = change({ target: { value: "1" } }), second = change({ target: { value: "2" } });
  ctx.f.styles.splice(0).reverse().forEach((f) => f());
  await Promise.all([first, second]);
  assert.deepEqual(curves()[0], { id: 2, song: "A" });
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

// Suchfeld mit falschem Eingabefeld und einer Suche, deren Antwort erst mit answer() kommt.
test("a word in the text counts at most once per visualizer theme", () => {
  const ctx = vm.createContext({});
  vm.runInContext(read("src/80-viz-kern.js") + "\nglobalThis.t = { count: vizThemeCount, detect: vizDetectTheme, themes: VIZ_THEMES };", ctx);
  const { count, detect, themes } = ctx.t;
  for (const [key, text, hits] of [
    ["fruehling", "flower", 1],
    ["fruehling", "flowers", 1],
    ["fruehling", "flowers flower", 2],
    ["stadt", "hip hop", 1],
    ["stadt", "hip hop and rap, hip hop", 3],
  ]) assert.equal(count(text, themes[key].words), hits, text);
  // No list word may count twice on its own, in any theme.
  for (const [key, theme] of Object.entries(themes)) {
    for (const word of theme.words) assert.equal(count(word, theme.words), 1, `${key}: ${word}`);
  }
  const lyrics = (text) => detect([{ text, w: 0.25, cap: 5 }]);
  assert.equal(lyrics("flowers flowers"), null);
  assert.equal(lyrics("flowers flowers flowers flowers"), "fruehling");
});

function searchBox(seed = false) {
  const src = read("src/50-beobachten.js");
  const timers = [], handlers = {};
  let finish;
  const attrs = () => ({
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = String(value); },
    removeAttribute(name) { delete this.attributes[name]; },
  });
  const input = { ...attrs(), value: "", addEventListener: (type, fn) => (handlers[type] = fn), focus() {} };
  const drop = {
    ...attrs(), id: seed ? "pmx-drop" : "pmx-adddrop", innerHTML: "", options: [],
    querySelectorAll(selector) {
      assert.equal(selector, ".res");
      this.options = Array.from(this.innerHTML.matchAll(/data-i="(\d+)"/g), ([, i]) => ({
        ...attrs(), dataset: { i }, addEventListener(type, fn) { this[type] = fn; },
      }));
      return this.options;
    },
  };
  const ctx = vm.createContext({
    esc: String, safe: (fn) => fn(), search: () => new Promise((resolve) => (finish = resolve)),
    setTimeout: (fn) => timers.push(fn), clearTimeout: (id) => { if (id) timers[id - 1] = null; },
    document: { activeElement: input },
  });
  vm.runInContext(src.slice(src.indexOf("  function bindSongArtistSearch")) + "\nglobalThis.bind = bindSongArtistSearch;", ctx);
  if (seed) {
    const ui = read("src/70-oberflaeche.js");
    ctx.$ = (id) => id === "#pmx-search" ? input : drop;
    ctx.state = { seeds: [] };
    ctx.renderChips = () => {};
    vm.runInContext(ui.slice(ui.indexOf('    const input = $("#pmx-search")'), ui.indexOf('    $("#pmx-learn").addEventListener')), ctx);
  } else {
    ctx.bind(input, drop, () => {});
  }
  return {
    input, drop,
    type: (value) => { input.value = value; handlers.input(); },
    press: (key) => handlers.keydown({ key, preventDefault() {} }),
    leave: () => { ctx.document.activeElement = null; handlers.blur(); },
    runTimers: () => timers.splice(0).forEach((fn) => fn?.()),
    answer: async (names = ["Hello"]) => {
      finish({ tracks: names.map((name) => ({ name, image: "", artists: [{ name: "X" }] })), artists: [] });
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

for (const seed of [false, true]) {
  test((seed ? "seed" : "add song") + " search exposes the active suggestion and clears it on close", async () => {
    const box = searchBox(seed);
    const { input, drop } = box;
    assert.equal(input.attributes.role, "combobox");
    assert.equal(input.attributes["aria-controls"], drop.id);
    assert.equal(input.attributes["aria-expanded"], "false");
    assert.equal(drop.attributes.role, "listbox");
    box.type("rain");
    box.runTimers();
    await box.answer(["Rain One", "Rain Two"]);
    assert.equal(input.attributes["aria-expanded"], "true");
    assert.equal(drop.options.length, 2);
    const check = (index) => {
      assert.ok(drop.options[index].id);
      assert.equal(input.attributes["aria-activedescendant"], drop.options[index].id);
      drop.options.forEach((option, i) => {
        assert.equal(option.attributes.role, "option");
        assert.equal(option.attributes["aria-posinset"], String(i + 1));
        assert.equal(option.attributes["aria-setsize"], "2");
        assert.equal(option.attributes["aria-selected"], String(i === index));
      });
    };
    check(0);
    box.press("ArrowDown");
    check(1);
    box.press("ArrowUp");
    check(0);
    box.press("Escape");
    assert.equal(input.attributes["aria-expanded"], "false");
    assert.equal(input.attributes["aria-activedescendant"], undefined);
    assert.equal(drop.innerHTML, "");
  });
}

test("search results open the dropdown while the query is still there", async () => {
  const box = searchBox();
  box.type("hello");
  box.runTimers();
  await box.answer();
  assert.match(box.drop.innerHTML, /Hello/);
});

for (const [name, close] of [
  ["clearing the field", (box) => box.type("")],
  ["shortening the query to one character", (box) => box.type("h")],
  ["Escape", (box) => box.press("Escape")],
  ["leaving the field", (box) => { box.leave(); box.runTimers(); }],
]) {
  test(`a late search answer keeps the dropdown closed after ${name}`, async () => {
    const box = searchBox();
    box.type("hello");
    box.runTimers();
    close(box);
    await box.answer();
    assert.equal(box.drop.innerHTML, "");
    assert.equal(box.input.attributes["aria-expanded"], "false");
    assert.equal(box.input.attributes["aria-activedescendant"], undefined);
  });
}

test("vizDetectTheme detects short words in hyphenated names without breaking multi-word or substring rules", () => {
  const ctx = vm.createContext({});
  vm.runInContext(`${read("src/80-viz-kern.js")}\nglobalThis.vizDetectTheme = vizDetectTheme; globalThis.vizThemeCount = vizThemeCount;`, ctx);
  assert.equal(ctx.vizDetectTheme([{ text: "Deutsch-Rap", w: 3, cap: 2 }]), "stadt");
  assert.equal(ctx.vizDetectTheme([{ text: "Love-Songs", w: 3, cap: 2 }]), "liebe");
  assert.equal(ctx.vizDetectTheme([{ text: "80s-Hits", w: 3, cap: 2 }]), "retro");
  assert.equal(ctx.vizDetectTheme([{ text: "lo-fi beats", w: 3, cap: 2 }]), "chill");
  assert.equal(ctx.vizDetectTheme([{ text: "hip hop mix", w: 3, cap: 2 }]), "stadt");
  assert.equal(ctx.vizThemeCount("season", ["sea"]), 0);
});

test("Mix buttons use adjacent playlist rows even when some entries are not tracks", async () => {
  const kernel = read("src/00-kern.js");
  const trackFromItem = kernel.slice(kernel.indexOf("  function trackFromItem"), kernel.indexOf("  async function search("));
  const items = ["track:A", "local:x", "track:B", "track:C", "episode:y", "track:D", "track:E"]
    .map((id) => ({ uid: id, name: id, uri: "spotify:" + id }));
  let row = 0, click;
  const calls = [];
  const grid = { querySelectorAll: () => items.map((_, i) => ({
    getAttribute: () => String(i + 2), getBoundingClientRect: () => ({ bottom: i * 50 }),
  })) };
  const button = {
    closest: () => grid, getBoundingClientRect: () => ({ top: row * 50 - 5, height: 10 }),
    addEventListener: (_, handler) => { click = handler; },
  };
  const play = { getAttribute: () => "Play transition", parentElement: { querySelector: () => null }, insertAdjacentElement() {} };
  const ctx = vm.createContext({
    console, Spicetify: {}, idOf: (uri) => uri.split(":").pop(), img: () => "", RECIPE: "recipe",
    state: { ownLists: [{ uri: "playlist" }] }, playlistFromPath: () => "playlist", notify() {},
    document: { createElement: () => button, querySelectorAll: (q) => q === "main button[aria-label]" ? [play] : [] },
    P: { PlaylistAPI: { getContents: async () => ({ items }) } },
  });
  vm.runInContext(trackFromItem + read("src/40-playlists.js") + read("src/60-mix-ansicht.js"), ctx);
  ctx.improveTransition = async (_, a, b) => { calls.push([a.uid, b.uid]); return "ok"; };
  ctx.injectMixUI();
  for (; row < items.length; row++) await click({ stopPropagation() {} });
  assert.deepEqual(calls, [["track:B", "track:C"], ["track:D", "track:E"]]);
});

test("similar suggestions leave out other versions of songs in the playlist, the list and earlier lists", async () => {
  const kernel = read("src/00-kern.js");
  const songKeyCode = kernel.slice(kernel.indexOf("  const songKey ="), kernel.indexOf("  // bricht nach ms ab"));
  const song = (uri, name, artist = "Band X") => ({ uri, name, artists: [{ uri: "artist:" + artist, name: artist }] });
  let top;
  const ctx = vm.createContext({
    console, state: {},
    pool: async (items, _n, fn) => { for (const x of items) await fn(x); },
    safe: async (fn) => fn(),
    features: async () => {},
    radioTracks: async () => [],
    artistInfo: async () => ({ related: [], top }),
  });
  vm.runInContext(songKeyCode + read("src/20-vorschlaege.js") + read("src/40-playlists.js") + "\nglobalThis.suggest = suggestForPlaylist;", ctx);
  const names = async () => Array.from(await ctx.suggest([song("uri:1", "Night Drive")]), (c) => c.track.name).sort();

  top = [song("uri:2", "Night Drive - Remastered"), song("uri:3", "Other Song"), song("uri:4", "Other Song (Live)"),
    song("uri:5", "Night Drive", "Someone Else")];
  const first = await names();
  assert.equal(first.length, 2, first.join());
  assert.ok(first.includes("Night Drive"), "the same title by another artist is another song");
  assert.equal(first.filter((n) => n.startsWith("Other Song")).length, 1);

  // "More suggestions": another version of a song that was already shown does not come back.
  top = [song("uri:6", "Other Song - Acoustic"), song("uri:7", "Third Song")];
  assert.deepEqual(await names(), ["Third Song"]);
});

test("switching playlists resets seen suggestions while reloading the same playlist preserves them", async () => {
  const song = (uri, artist) => ({ uri, name: uri, artists: [{ uri: artist, name: artist }] });
  const state = {};
  const ctx = vm.createContext({
    console,
    state,
    store: () => null,
    safe: async (f) => { try { return await f(); } catch { return null; } },
    songKey: (t) => t.name,
    pool: async (a, _n, f) => { for (const x of a) await f(x); },
    features: async () => {},
    radioTracks: async () => [],
    artistInfo: async () => ({ related: [], top: [song("hit 1", "Band X"), song("hit 2", "Band X")] }),
    P: { PlaylistAPI: { getContents: async () => ({ items: [] }), getMetadata: async () => ({ name: "p" }) } },
  });
  vm.runInContext(
    `${read("src/20-vorschlaege.js")}\n${read("src/40-playlists.js")}\n${read("src/55-vorschlaege-mehr.js")}\nglobalThis.suggest = suggestForPlaylistMode; globalThis.load = loadSource;`,
    ctx,
  );

  await ctx.load("playlist A");
  const tracksA = [song("playlist A own song", "Band X")];
  const firstA = await ctx.suggest(tracksA, "similar");
  assert.deepEqual(Array.from(firstA, (c) => c.track.uri).sort(), ["hit 1", "hit 2"]);
  state.suggSeenKeys.add("playlist A own song");

  // Reloading the same playlist (e.g. after adding/removing a song) keeps seen tracks hidden.
  await ctx.load("playlist A");
  const secondA = await ctx.suggest(tracksA, "similar");
  assert.deepEqual(Array.from(secondA), []);
  assert.equal(state.suggSeenKeys.has("playlist A own song"), true);

  // Reopening the same playlist after state.src is cleared (e.g. after saving edits) keeps seen tracks hidden.
  state.src = null;
  await ctx.load("playlist A");
  const thirdA = await ctx.suggest(tracksA, "similar");
  assert.deepEqual(Array.from(thirdA), []);
  assert.equal(state.suggSeenKeys.has("playlist A own song"), true);

  // Switching to a different playlist resets both suggSeen and suggSeenKeys.
  await ctx.load("playlist B");
  assert.equal(state.suggSeen.size, 0);
  assert.equal(state.suggSeenKeys.size, 0);
  const firstB = await ctx.suggest([song("playlist B own song", "Band X")], "similar");
  assert.deepEqual(Array.from(firstB, (c) => c.track.uri).sort(), ["hit 1", "hit 2"]);
});

test("Space presses a button reached with the keyboard and otherwise toggles playback", () => {
  const source = read("src/83-viz-oberflaeche.js");
  const start = source.indexOf("    let keyFocus = null;"), end = source.indexOf('    window.addEventListener("keydown", viz.onKey, true);');
  assert.ok(start >= 0 && end > start, "key handler not found");
  const log = [];
  let focusin;
  const document = { activeElement: null };
  const ctx = vm.createContext({
    viz: {}, document, el: { addEventListener: (type, f) => { if (type === "focusin") focusin = f; } },
    Spicetify: { Player: { togglePlay: () => log.push("togglePlay") } }, safe: (f) => f(), setTimeout() {}, vizUpdatePlayer() {},
  });
  vm.runInContext(source.slice(start, end), ctx);
  // :focus-visible turns true on the key press, also for a clicked button, as in Chromium.
  const button = (byKeyboard, tagName = "BUTTON") => {
    const node = { tagName, type: "range", visible: byKeyboard, matches: () => node.visible, blur: () => log.push("blur") };
    document.activeElement = node;
    focusin({ target: node });
    return node;
  };
  const space = () => {
    log.length = 0;
    if (document.activeElement) document.activeElement.visible = true;
    ctx.viz.onKey({ key: " ", code: "Space", preventDefault: () => log.push("preventDefault"), stopPropagation() {} });
    return log.join();
  };

  button(true);
  assert.equal(space(), "", "the browser presses the button");
  assert.equal(space(), "", "and again, the focus stays");
  button(false);
  assert.equal(space(), "blur,togglePlay,preventDefault", "clicked with the mouse");
  button(true, "INPUT");
  assert.equal(space(), "blur,togglePlay,preventDefault", "Space does nothing on a slider");
  button(true);
  document.activeElement = null;
  assert.equal(space(), "togglePlay,preventDefault", "no focus");
});

test("Visualisierung verschiebt nur den letzten Klammerzusatz in die Künstlerzeile", () => {
  const ctx = vm.createContext({ esc: String, clearInterval });
  vm.runInContext(read("src/83-viz-oberflaeche.js") + "\nglobalThis.view = { viz, vizRenderTitle };", ctx);
  const { viz, vizRenderTitle } = ctx.view;
  const titleNode = { dataset: {} }, artistNode = {};
  viz.$v = (selector) => ({ ".pmx-viz-title": titleNode, ".pmx-viz-artist": artistNode })[selector];

  for (const [title, main, extra] of [
    ["Mint (feat. Elm) (Live)", "Mint (feat. Elm)", "Live"],
    ["Mint (Live)", "Mint", "Live"],
    ["Mint - Live", "Mint", "Live"],
    ["Mint", "Mint", ""],
  ]) {
    viz.data = { title, artist: "Testband" };
    vizRenderTitle();
    assert.equal(artistNode.textContent, extra ? "Testband  —  " + extra : "Testband");
    assert.equal(titleNode.innerHTML.replace(/<[^>]+>/g, ""), main);
  }
});

function loadStorageAndPlaylistOps({ setItemImpl, itemsAfterAdd = [], initialItems } = {}) {
  const kernel = read("src/00-kern.js");
  const storeStart = kernel.indexOf("  function store(key, value) {");
  const storeEnd = kernel.indexOf("\n\n  // ---", storeStart);
  assert.ok(storeStart >= 0 && storeEnd > storeStart, "store() not found");

  const mem = new Map();
  const calls = { add: 0, remove: 0, move: 0, setMixState: 0, setTransition: 0 };
  let playlist = initialItems ?? [
    { uid: "u1", uri: "spotify:track:1", name: "One", artists: [{ name: "A" }], duration: { milliseconds: 1000 } },
    { uid: "u2", uri: "spotify:track:2", name: "Two", artists: [{ name: "B" }], duration: { milliseconds: 1000 } },
  ];

  const localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => {
      if (setItemImpl) setItemImpl(k, v, mem);
      else mem.set(k, v);
    },
  };

  const state = {
    src: {
      uri: "spotify:playlist:test",
      name: "Test Mix",
      items: [
        { uid: "u1", uri: "spotify:track:1" },
        { uid: "u2", uri: "spotify:track:2" },
      ],
      removed: new Set(["u2"]),
      added: [{ uri: "spotify:track:3", isNew: true }],
    },
    ordered: [
      { uri: "spotify:track:3", isNew: true },
      { uid: "u1", uri: "spotify:track:1" },
    ],
    plan: [{ tmpl: null }],
  };

  const P = {
    PlaylistAPI: {
      getContents: async () => ({ items: playlist }),
      remove: async (_uri, rem) => {
        calls.remove += rem.length;
        const rm = new Set(rem.map((r) => r.uid));
        playlist = playlist.filter((i) => !rm.has(i.uid));
      },
      add: async (_uri, uris) => {
        calls.add += uris.length;
        uris.forEach((uri, idx) => {
          const item = itemsAfterAdd[idx] || { uid: `new-${idx + 1}`, uri };
          playlist.push(item);
        });
      },
      move: async (_uri, items, loc) => {
        calls.move += items.length;
        const uid = items[0].uid;
        const from = playlist.findIndex((i) => i.uid === uid);
        if (from < 0) return;
        const [moved] = playlist.splice(from, 1);
        if (loc.before === "start") playlist.unshift(moved);
        else if (loc.after?.uid) {
          const after = playlist.findIndex((i) => i.uid === loc.after.uid);
          playlist.splice(after + 1, 0, moved);
        }
      },
    },
  };

  const MIX = {
    setMixState: async () => { calls.setMixState++; },
    setTransitionForTrack: async () => { calls.setTransition++; },
    invalidateTransitionCache: () => {},
    getCustomTransitionForTrackPair: async () => ({ preset: { id: "p1" } }),
  };

  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error() {} },
    localStorage,
    state,
    P,
    MIX,
    RECIPE: "recipe",
    sleep: async () => {},
    withTimeout: (p) => p,
    pool: async (arr, _n, fn) => { for (const x of arr) await fn(x); },
    compose: () => ({ preset: { id: "p1" }, overlap: { durationBars: 4, startAMs: 0 } }),
    trackFromItem: (i) => i,
    safe: async (fn) => { try { return await fn(); } catch { return null; } },
  });

  vm.runInContext(
    `${kernel.slice(storeStart, storeEnd)}\n${read("src/40-playlists.js")}\nglobalThis.api = { store, applyToExisting };`,
    ctx,
  );
  return { ...ctx.api, mem, calls, state, playlistAPI: P.PlaylistAPI };
}

test("applyToExisting only fills the selected track slots, including on retries", async () => {
  const entries = [
    ["p", "episode:intro"], ["a", "track:1"], ["x", "local:file"], ["b", "track:2"],
    ["q", "episode:talk"], ["c", "track:1"], ["z", "track:not-loaded"],
  ].map(([uid, kind]) => ({ uid, uri: "spotify:" + kind }));
  const { applyToExisting, calls, state, playlistAPI } = loadStorageAndPlaylistOps({ initialItems: entries });
  const [a, b, c] = [entries[1], entries[3], entries[5]];
  Object.assign(state.src, { items: [a, b, c], removed: new Set(), added: [] });
  state.ordered = [a, b, c];
  state.plan = [{ kept: true }, { kept: true }];
  const order = () => entries.map((i) => i.uid);
  await applyToExisting();
  assert.deepEqual(order(), ["p", "a", "x", "b", "q", "c", "z"]);
  assert.equal(calls.move, 0);

  // Drop one move. The next pass must still use the original slots.
  const move = playlistAPI.move;
  let dropped = false;
  playlistAPI.move = async (uri, items, location) => {
    assert.ok(["a", "b", "c"].includes(items[0].uid));
    if (items[0].uid === "a" && !dropped) { dropped = true; return; }
    await move(uri, items, location);
  };
  state.ordered = [c, a, b];
  await applyToExisting();
  assert.ok(dropped);
  assert.deepEqual(order(), ["p", "c", "x", "a", "q", "b", "z"]);

  // A missing anchor UID cannot be used as a move destination.
  const moves = calls.move;
  delete entries[2].uid;
  state.ordered = [a, b, c];
  await assert.rejects(applyToExisting(), /cannot be told apart/);
  assert.equal(calls.move, moves);
});

test("store() reports true/false on writes while keeping read behaviour", () => {
  let failWrite = false;
  const { store } = loadStorageAndPlaylistOps({
    setItemImpl: (k, v, mem) => {
      if (failWrite) throw Object.assign(new Error("QuotaExceededError"), { name: "QuotaExceededError" });
      mem.set(k, v);
    },
  });

  assert.equal(store("missing"), null);
  assert.equal(store("sample", { a: 1 }), true);
  assert.deepEqual(JSON.parse(JSON.stringify(store("sample"))), { a: 1 });

  failWrite = true;
  assert.equal(store("sample", { a: 2 }), false);
  assert.deepEqual(JSON.parse(JSON.stringify(store("sample"))), { a: 1 });
});

test("applyToExisting aborts before modifying playlist when initial backup fails", async () => {
  const { applyToExisting, calls } = loadStorageAndPlaylistOps({
    setItemImpl: () => {
      throw Object.assign(new Error("QuotaExceededError"), { name: "QuotaExceededError" });
    },
  });

  await assert.rejects(
    () => applyToExisting(),
    /The backup could not be saved \(storage full\)\. The playlist was not changed\./,
  );
  assert.deepEqual(calls, { add: 0, remove: 0, move: 0, setMixState: 0, setTransition: 0 });
});

test("applyToExisting completes normally when storage succeeds", async () => {
  const { applyToExisting, calls, mem, state } = loadStorageAndPlaylistOps();
  const res = await applyToExisting();

  assert.equal(res.backupPartial, false);
  assert.equal(res.ok, 1);
  assert.equal(calls.remove, 1);
  assert.equal(calls.add, 1);
  assert.ok(calls.move >= 1);
  assert.equal(calls.setMixState, 1);
  assert.equal(calls.setTransition, 1);
  assert.equal(state.src.added[0].isNew, false);

  const backups = JSON.parse(mem.get("playlistMixer:backups"));
  assert.deepEqual(backups["spotify:playlist:test"].added, ["new-1"]);
  assert.equal(backups["spotify:playlist:test"].order.length, 2);
});

test("applyToExisting preserves initial backup and flags partial backup when second backup fails", async () => {
  let writes = 0;
  const { applyToExisting, calls, mem } = loadStorageAndPlaylistOps({
    setItemImpl: (k, v, mem) => {
      if (k === "playlistMixer:backups") {
        writes++;
        if (writes === 2) throw Object.assign(new Error("QuotaExceededError"), { name: "QuotaExceededError" });
      }
      mem.set(k, v);
    },
  });

  const res = await applyToExisting();
  assert.equal(res.backupPartial, true);
  assert.equal(res.ok, 1);
  assert.equal(calls.remove, 1);
  assert.equal(calls.add, 1);
  assert.equal(calls.setMixState, 1);
  assert.equal(calls.setTransition, 1);

  const backups = JSON.parse(mem.get("playlistMixer:backups"));
  assert.deepEqual(backups["spotify:playlist:test"].added, []);
  assert.equal(backups["spotify:playlist:test"].order.length, 2);
});

test("learn() keeps the saved profile when a run finds no transitions", async () => {
  const src = read("src/30-mix.js");
  const start = src.indexOf("  async function learn(");
  const end = src.indexOf("\n  }", start) + 4;
  assert.ok(start >= 0 && end > start, "learn() not found");

  const saved = { samples: [{ bars: 4, w: 2 }], updated: "2026-12-01T00:00:00.000Z" };
  let writes = 0;
  let storedProfile = saved;
  const ctx = {
    profile: saved,
    store: (k, v) => {
      if (v === undefined) return k === "written" ? {} : storedProfile;
      if (k === "profile") { writes++; storedProfile = v; }
      return true;
    },
    P: {
      username: "me",
      RootlistAPI: { getContents: async () => ({ items: [] }) },
      PlaylistAPI: { getContents: async () => { throw new Error("boom"); } },
    },
    MIX: { getCustomTransitionForTrackPair: async () => null },
    RECIPE: "r",
    safe: async (fn) => { try { return await fn(); } catch { return null; } },
    pool: async (items, _n, fn) => { for (const x of items) await fn(x); },
    search: async () => ({ playlists: [] }),
    trackFromItem: () => null,
    features: async () => ({}),
    pairVec: () => ({}),
    clone: (x) => x,
  };
  const learn = vm.runInNewContext(`(${src.slice(start, end)})`, ctx);
  const res = await learn(false);
  assert.equal(writes, 0);
  assert.equal(storedProfile.samples.length, 1);
  assert.equal(res, saved);
});

test("loadSource() keeps song suggestions for the same playlist and clears them on switch", async () => {
  const src = read("src/40-playlists.js");
  const start = src.indexOf("  async function loadSource(");
  const end = src.indexOf("\n  }", start) + 4;
  assert.ok(start >= 0 && end > start, "loadSource() not found");

  const sugg = [{ track: { uri: "spotify:track:s1" } }, { track: { uri: "spotify:track:s2" } }];
  const state = { suggFor: "spotify:playlist:a", suggSeen: new Set(["x"]), suggSeenKeys: new Set(["k"]), songSugg: sugg, src: null };
  const ctx = {
    state,
    playlistItems: async () => [],
    safe: async (fn) => { try { return await fn(); } catch { return null; } },
    P: { PlaylistAPI: { getMetadata: async () => ({ name: "PL" }) } },
    store: () => ({}),
    itemsToTracks: () => [],
    pool: async () => {},
    withTimeout: (p) => p,
    MIX: {},
    sig: () => "",
    readTransitions: async () => {},
  };
  const loadSource = vm.runInNewContext(`(${src.slice(start, end)})`, ctx);

  await loadSource("spotify:playlist:a");
  assert.equal(state.songSugg, sugg);
  assert.equal(state.suggSeen.size, 1);

  await loadSource("spotify:playlist:b");
  assert.equal(state.songSugg, null);
  assert.equal(state.suggFor, "spotify:playlist:b");
  assert.equal(state.suggSeen.size, 0);
});

test("knownArtists() does not cache when a request fails, and caches when all succeed", async () => {
  const src = read("src/40-playlists.js");
  const start = src.indexOf("  async function knownArtists()");
  const end = src.indexOf("\n  }", start) + 4;
  assert.ok(start >= 0 && end > start, "knownArtists() not found");

  const saved = new Map();
  let libFail = true;
  let plFail = false;
  const ctx = {
    store: (k, v) => {
      if (v === undefined) return saved.get(k) || null;
      saved.set(k, v);
      return true;
    },
    safe: async (fn) => { try { return await fn(); } catch { return null; } },
    P: {
      LibraryAPI: {
        getContents: async () => {
          if (libFail) throw new Error("lib boom");
          return { items: [{ uri: "spotify:artist:1", name: "Artist 1" }] };
        },
      },
    },
    ownPlaylists: async () => [{ uri: "spotify:playlist:p1" }],
    playlistItems: async () => {
      if (plFail) throw new Error("pl boom");
      return [{ artists: [{ uri: "spotify:artist:2", name: "Artist 2" }] }];
    },
  };
  const knownArtists = vm.runInNewContext(`(${src.slice(start, end)})`, ctx);

  const r1 = await knownArtists();
  assert.equal(r1.known.has("spotify:artist:2"), true);
  assert.equal(saved.has("known"), false);

  libFail = false;
  plFail = true;
  const r2 = await knownArtists();
  assert.equal(r2.known.has("spotify:artist:1"), true);
  assert.equal(saved.has("known"), false);

  plFail = false;
  const r3 = await knownArtists();
  assert.equal(r3.known.has("spotify:artist:1"), true);
  assert.equal(r3.known.has("spotify:artist:2"), true);
  assert.equal(saved.has("known"), true);
  assert.equal(saved.get("known").known.length, 2);
});

test("genre detection matches Hip-Hop and ignores travel, therapy and salt", () => {
  const src = read("src/55-vorschlaege-mehr.js");
  const start = src.indexOf("const GENRES = [");
  const end = src.indexOf("];", start) + 2;
  const ctx = vm.createContext({});
  vm.runInContext(`${src.slice(start, end)}\nglobalThis.GENRES = GENRES;`, ctx);
  const genre = (name) => ctx.GENRES.find((g) => g[0].test(name))?.[1];
  assert.equal(genre("Hip-Hop"), "rap");
  assert.equal(genre("Deutschrap"), "rap");
  assert.equal(genre("RapCaviar"), "rap");
  assert.equal(genre("Warehouse Techno"), "electronic");
  assert.equal(genre("K-Pop"), "pop");
  assert.equal(genre("Punk Rock"), "rock");
  assert.equal(genre("Soulful"), "rnb");
  assert.equal(genre("Travel"), undefined);
  assert.equal(genre("Graveyard"), undefined);
  assert.equal(genre("Therapy"), undefined);
  assert.equal(genre("Salt"), undefined);
});

test("learned transition preferences need enough samples and favour the heavier votes", () => {
  const src = read("src/30-mix.js");
  const start = src.indexOf("  function pairVec(");
  const end = src.indexOf("\n  // wählt die Vorlage", start);
  assert.ok(start >= 0 && end > start, "learning helpers not found");
  const sandbox = { store: () => null, keyCost: () => 0, bpmDiff: () => ({ pct: 0 }) };
  vm.runInNewContext(
    `${src.slice(start, end)}; globalThis.learned = { weightedMedian, predict, setSamples: (s) => { profile.samples = s; } };`,
    sandbox,
  );
  const { weightedMedian, predict, setSamples } = sandbox.learned;
  const x = { kc: 0, bpm: 0, de: 0, ea: 0.5, eb: 0.5, beat: 0 };
  const sample = (id, w, bars, dx = 0) => ({ x: { ...x, kc: dx }, preset: { id }, bars, w });

  assert.equal(weightedMedian([]), 0);
  assert.equal(weightedMedian([[8, 1], [16, 3]]), 16);

  setSamples([sample(1, 1, 8), sample(2, 1, 8)]);
  assert.equal(predict(x), null, "fewer than six samples should not predict");

  // Six close samples for preset 2 outweigh six far ones for preset 1,
  // and only the nine nearest samples count.
  setSamples([
    ...Array.from({ length: 6 }, () => sample(2, 2, 16)),
    ...Array.from({ length: 6 }, () => sample(1, 1, 4, 10)),
  ]);
  const pred = predict(x);
  assert.ok(pred.votes.get(2) > (pred.votes.get(1) || 0));
  assert.ok([4, 8, 16, 32].includes(pred.bars));
  assert.equal(pred.bars, 16);

  // Same distance for all samples, so only the weight decides.
  setSamples([
    ...Array.from({ length: 3 }, () => sample(1, 1, 16)),
    ...Array.from({ length: 3 }, () => sample(2, 3, 16)),
  ]);
  const weighted = predict(x);
  assert.ok(weighted.votes.get(2) > weighted.votes.get(1));
  assert.equal(weighted.bars, 16);

  // Nine close samples fill the neighbour list, so a far sample
  // gets no vote however heavy it is.
  setSamples([
    ...Array.from({ length: 9 }, () => sample(2, 1, 16)),
    sample(1, 1000, 4, 10),
  ]);
  const nearest = predict(x);
  assert.equal(nearest.votes.has(1), false);
  assert.ok(nearest.votes.get(2) > 0);

  // Bars snap to the nearest of 4, 8, 16, 32.
  setSamples(Array.from({ length: 6 }, () => sample(2, 1, 13)));
  assert.equal(predict(x).bars, 16);
});

test("visualizer multi-word themes require complete word boundaries", () => {
  const ctx = vm.createContext({});
  vm.runInContext(read("src/80-viz-kern.js") + "\nglobalThis.t = { count: vizThemeCount, detect: vizDetectTheme, themes: VIZ_THEMES };", ctx);
  const { count, detect, themes } = ctx.t;
  const theme = (text) => detect([{ text, w: 3, cap: 3 }]);
  assert.equal(theme("Friendship Hope"), null);
  assert.equal(theme("Saturn Upside"), null);
  assert.equal(theme("Hip Hop Classics"), "stadt");
  assert.equal(theme("Turn Up!"), "party");
  assert.equal(theme("lo-fi beats"), "chill");

  for (const text of ["ähip hop", "hip hopö", "hip hopß", "12hip hop", "hip hop2"]) {
    assert.equal(count(text, ["hip hop"]), 0, text);
  }
  assert.equal(count("xlo-fi", ["lo-fi"]), 0);
  assert.equal(count("lo-fix", ["lo-fi"]), 0);
  assert.equal(count("(HIP HOP),hip hop!", ["hip hop"]), 2);
  assert.equal(count("lo-fi-lo-fi", ["lo-fi"]), 2);
  assert.equal(count("hip-hop", ["hip hop"]), 0);
  assert.equal(count("flowers", themes.fruehling.words), 1);
  assert.equal(count("schneeflocken", themes.winter.words), 1);
  assert.equal(count("trapdoors", themes.stadt.words), 0);
  assert.equal(count("Deutsch-Rap", themes.stadt.words), 1);
});
