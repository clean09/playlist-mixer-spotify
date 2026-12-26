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

for (const mode of ["ask", "auto"]) {
  const hits = (world) => (mode === "ask" ? world.pending() : world.uris().slice(1));

  test(`${mode}: a song of the playlist is no hit when it is released again`, async () => {
    const world = watcher(mode, [song("single", "Night Drive")], [[song("album", "Night Drive"), song("remaster", "Night Drive - Remastered"), song("new", "Other")]]);
    await world.check();
    assert.deepEqual(hits(world), ["new"]);
  });

  test(`${mode}: single and album of one new song give one hit, now and later`, async () => {
    const world = watcher(mode, [song("old")], [[song("single", "Night Drive")], [song("album", "Night Drive")]]);
    assert.equal(await world.check(), 1);
    assert.deepEqual(hits(world), ["single"]);
    if (mode === "ask") world.reject();
    else world.playlist.pop();
    assert.equal(await world.check(), 0);
    assert.deepEqual(hits(world), []);
  });

  test(`${mode}: the same title by another artist is another song`, async () => {
    const world = watcher(mode, [song("a", "Night Drive", "A"), song("b", "Else", "B")], [[song("c", "Night Drive", "B")]]);
    await world.check();
    assert.ok((mode === "ask" ? world.pending() : world.uris()).includes("c"));
  });
}

test("a song that waits for confirmation is not offered again as an album track", async () => {
  const world = watcher("ask", [song("old")], [[song("single", "Night Drive")]]);
  await world.check();
  world.releases.push([song("album", "Night Drive")]);
  await world.check();
  assert.deepEqual(world.pending(), ["single"]);
});
