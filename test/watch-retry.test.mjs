import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

const kernel = read("00-kern.js");
const songKeyCode = kernel.slice(kernel.indexOf("  const songKey ="), kernel.indexOf("  // bricht nach ms ab"));
const watchCode = read("50-beobachten.js").split("  setTimeout(() => safe(() => checkWatches())")[0];
const song = (uri, name = uri, artist = "A") => ({ uri, name, artists: [{ uri: "artist:" + artist, name: artist }] });

// Führt checkWatches mit einer erfundenen Playlist und erfundenen Neuerscheinungen aus.
function watcher(mode, playlist, releases) {
  const mem = { watches: { pl: { mode, name: "Test", seen: [] } } };
  const world = { playlist, releases, notes: [], add(t) { t.uid = "uid:" + t.uri; this.playlist.push(t); } };
  const ctx = vm.createContext({
    console: { warn() {} },
    store: (key, value) => (value === undefined ? mem[key] ?? null : ((mem[key] = JSON.parse(JSON.stringify(value))), true)),
    safe: async (fn) => { try { return await fn(); } catch { return null; } },
    playlistItems: async () => world.playlist, itemsToTracks: (items) => items,
    artistCache: new Map(), artistInfo: async () => ({ releases: world.releases.map((_, i) => ({ uri: String(i), date: Date.now() })) }),
    albumTracks: async (i) => world.releases[i].map((t) => ({ ...t })),
    playlistProfile: async () => ({ threshold: 1 }), fitDistance: () => 0,
    pool: async (items, _n, fn) => { for (const x of items) await fn(x); },
    features: async () => {}, analyzeTracks: async () => {}, bestGap: () => 1,
    addAndAssign: async (_uri, [t]) => world.add(t),
    planPair: async () => ({}), compose: () => ({}), writeAll: async () => world.write?.(),
    notify: (text) => world.notes.push(text), updateBadge() {},
  });
  vm.runInContext(songKeyCode + watchCode + "\nglobalThis.check = checkWatches;", ctx);
  return Object.assign(world, {
    check: () => ctx.check(),
    pending: () => (mem.pending || []).map((p) => p.track.uri),
    reject: () => (mem.pending = []),
    uris: () => world.playlist.map((t) => t.uri),
  });
}

test("a song that could not be added is tried again at the next check", async () => {
  const world = watcher("auto", [song("old")], [[song("new")]]);
  const { add } = world;
  world.add = () => { throw new Error("Spotify timeout"); };
  await world.check();
  assert.deepEqual(world.uris(), ["old"]);
  assert.deepEqual(world.notes, []);

  world.add = () => {}; // Spotify nimmt den Auftrag an, zeigt den Song aber nicht
  await world.check();
  assert.deepEqual(world.notes, []);

  world.add = add;
  await world.check();
  assert.deepEqual(world.uris(), ["old", "new"]);
  assert.equal(world.notes.length, 1);
  assert.match(world.notes[0], /„new“ .* hinzugefügt/);
});

test("a song that was added is not added again, even after it was removed by hand", async () => {
  const world = watcher("auto", [song("old")], [[song("new")]]);
  await world.check();
  world.playlist.pop();
  await world.check();
  assert.deepEqual(world.uris(), ["old"]);
  assert.equal(world.notes.length, 1);
});

test("a failure while writing the transition does not add the song twice", async () => {
  const world = watcher("auto", [{ ...song("old"), uid: "uid:old", hasAttr: true }], [[song("new")]]);
  let writes = 0;
  world.write = () => { writes += 1; throw new Error("Spotify timeout"); };
  await world.check();
  assert.equal(writes, 1);
  world.playlist.pop();
  await world.check();
  assert.deepEqual(world.uris(), ["old"]);
});

test("a song that is already in the playlist is not a failure", async () => {
  const world = watcher("auto", [song("old")], [[song("new")]]);
  let reads = 0;
  const before = world.playlist;
  // Der Song kommt zwischen der Prüfung und dem Einfügen in die Playlist.
  Object.defineProperty(world, "playlist", { configurable: true, get: () => (reads++ === 0 ? before : [...before, song("new")]) });
  await world.check();
  Object.defineProperty(world, "playlist", { value: before });
  await world.check();
  assert.deepEqual(world.uris(), ["old"]);
  assert.deepEqual(world.notes, []);
});

test("with confirmation a song is offered once", async () => {
  const world = watcher("ask", [song("old")], [[song("new")]]);
  await world.check();
  assert.deepEqual(world.pending(), ["new"]);
  world.reject();
  await world.check();
  assert.deepEqual(world.pending(), []);
});
