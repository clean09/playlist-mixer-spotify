import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const PL = "spotify:playlist:test";

// Mixes a simulated playlist, restores it and returns the order after both steps.
// L1, L2 … are local files. mixed: new order of the remaining songs, N1, N2 … are added songs.
async function mixAndRestore(songs, { mixed, editBackup }) {
  let playlist = songs.map((s) => ({ uid: "u-" + s, uri: s }));
  let copies = 0, moves = 0;
  const storage = {};
  const place = (entries, where) => {
    if (where.before === "start") return playlist.unshift(...entries);
    if (where.after === "end") return playlist.push(...entries);
    const k = playlist.findIndex((i) => i.uid === where.after.uid);
    assert.ok(k >= 0, "unknown position");
    playlist.splice(k + 1, 0, ...entries);
  };
  const ctx = vm.createContext({
    console,
    state: {},
    RECIPE: "recipe",
    store: (key, value) => (value === undefined ? storage[key] && JSON.parse(storage[key]) : !!(storage[key] = JSON.stringify(value))),
    trackFromItem: (i) => (i.uri.startsWith("L") ? null : { uri: i.uri }),
    safe: async (fn) => fn(),
    pool: (list, _, fn) => Promise.all(list.map(fn)),
    sleep: async () => {},
    compose: () => null,
    MIX: { setMixState: async () => {}, invalidateTransitionCache() {} },
    P: { PlaylistAPI: {
      getContents: async () => ({ items: [...playlist] }),
      getMetadata: async () => ({ name: "Test" }),
      add: async (_, uris, where) => place(uris.map((uri) => ({ uid: `copy-${++copies}`, uri })), where),
      remove: async (_, gone) => { playlist = playlist.filter((i) => !gone.some((g) => g.uid === i.uid)); },
      move: async (_, [{ uid }], where) => {
        moves++;
        const [entry] = playlist.splice(playlist.findIndex((i) => i.uid === uid), 1);
        assert.ok(!entry.uri.startsWith("L"), "local files must not be moved");
        place([entry], where);
      },
    } },
  });
  vm.runInContext(`${read("40-playlists.js")}\nglobalThis.api = { loadSource, applyToExisting, restoreOrder };`, ctx);
  const order = () => playlist.map((i) => i.uri);

  await ctx.api.loadSource(PL);
  const src = ctx.state.src;
  src.added = mixed.filter((s) => s.startsWith("N")).map((uri) => ({ uri, isNew: true }));
  src.removed = new Set(src.items.filter((t) => !mixed.includes(t.uri)).map((t) => t.uid));
  ctx.state.ordered = mixed.map((s) => src.added.find((t) => t.uri === s) || src.items.find((t) => t.uri === s));
  ctx.state.plan = [];
  await ctx.api.applyToExisting();
  const afterMix = order();
  if (editBackup) {
    const backups = JSON.parse(storage.backups);
    editBackup(backups[PL]);
    storage.backups = JSON.stringify(backups);
  }
  moves = 0;
  assert.equal(await ctx.api.restoreOrder(PL), true);
  return { afterMix, restored: order(), moves };
}

const check = async (before, mixed, afterMix) => {
  const result = await mixAndRestore(before.split(" "), { mixed: mixed.split(" ") });
  assert.equal(result.afterMix.join(" "), afterMix);
  assert.equal(result.restored.join(" "), before);
};

test("a restored song returns to its side of a local file", async () => {
  await check("A L1 B", "B", "L1 B");
  await check("L1 A B", "B", "L1 B");
  await check("A L1 B", "A", "A L1");
  await check("A B L1", "A", "A L1");
  await check("A B L1 C D L2 E", "A E", "A L1 L2 E");
});

test("a restored song returns to its place when the other songs were sorted", async () => {
  await check("A L1 B C", "C B", "L1 C B");
  await check("A B L1 C D", "D A", "D L1 A");
});

test("added songs leave no gap behind when they are removed again", async () => {
  await check("A L1 B", "N1 A B", "N1 L1 A B");
  await check("A L1 B C", "N1 C N2 B", "L1 N1 C N2 B");
});

test("removing an added song moves nothing when no other entries follow it", async () => {
  const { restored, moves } = await mixAndRestore(["L1", "A", "B", "C"], { mixed: ["N1", "A", "B", "C"] });
  assert.equal(restored.join(" "), "L1 A B C");
  assert.equal(moves, 0);
});

test("a restored song returns to its place in a playlist with more than 150 songs", async () => {
  const songs = Array.from({ length: 153 }, (_, i) => String(i + 1));
  const { restored } = await mixAndRestore(songs, { mixed: songs.slice(0, 150).filter((s) => s !== "3") });
  assert.deepEqual(restored, songs);
});

test("backups from older versions put a restored song behind the song before it", async () => {
  const old = (backup) => backup.order.forEach((o) => { delete o.prev; });
  const run = async (songs, mixed) => (await mixAndRestore(songs.split(" "), { mixed: mixed.split(" "), editBackup: old })).restored.join(" ");
  assert.equal(await run("A L1 B", "B"), "A L1 B");
  assert.equal(await run("A B L1 C", "C A"), "A B L1 C");
});
