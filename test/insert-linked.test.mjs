import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const watchCode = read("50-beobachten.js").split("  setTimeout(() => safe(() => checkWatches())")[0];

const PL = "spotify:playlist:test";
const RECIPE = "recipe";

// own: eigener Übergang, ext: Übergang der Erweiterung. n passt am besten direkt hinter den ersten Song.
async function insert(songs, { own = [], ext = [], open } = {}) {
  const items = songs.map((uri) => ({ uri, uid: "u-" + uri, formatListAttributes: own.includes(uri) || ext.includes(uri) ? { [RECIPE]: "1" } : {} }));
  const written = Object.fromEntries(ext.map((uri) => [`${PL}|u-${uri}`, "1|4|0"]));
  const transition = { preset: { id: 1 }, overlap: { durationBars: 4, startAMs: 0 } };
  const ctx = vm.createContext({
    console, RECIPE,
    state: { src: open ?? null },
    store: (key) => (key === "written" ? written : null),
    pool: (list, _, fn) => Promise.all(list.map(fn)),
    safe: (fn) => fn(),
    withTimeout: (promise) => promise,
    trackFromItem: (item) => ({ uri: item.uri }),
    MIX: { getCustomTransitionForTrackPair: async () => transition },
    sleep: async () => {},
    P: { PlaylistAPI: {
      getContents: async () => ({ items: [...items] }),
      add: async (_, [uri], where) => {
        const at = where.before ? 0 : items.findIndex((i) => i.uid === where.after.uid) + 1;
        items.splice(at, 0, { uri, uid: "u-" + uri });
      },
    } },
    features: async () => {},
    analyzeTracks: async () => {},
    pairEval: () => null,
    fallbackCost: (a, b) => (b.uri === "n" && a.uri === songs[0] ? 0 : a.uri === "n" || b.uri === "n" ? 5 : 9),
    planPair: async () => ({}),
    compose: () => null,
  });
  vm.runInContext(`${read("40-playlists.js")}\n${watchCode}\nglobalThis.insertTrack = insertTrack;`, ctx);
  await ctx.insertTrack(PL, { uri: "n", uid: null });
  return items.map((i) => i.uri).join(" ");
}

const openPlaylist = (songs, linked, uri = PL) => ({
  uri,
  items: songs.map((s) => ({ uri: s, uid: "u-" + s })),
  keepLink: new Set(linked.map((s) => "u-" + s)),
});

test("ein neuer Song trennt keinen eigenen Übergang", async () => {
  assert.equal(await insert(["a", "b"], { own: ["a"] }), "n a b");
});

test("von Hand verbundene Songs der geöffneten Playlist bleiben zusammen", async () => {
  assert.equal(await insert(["a", "b"], { open: openPlaylist(["a", "b"], ["a"]) }), "n a b");
});

test("Übergänge der Erweiterung sperren keine Stelle", async () => {
  assert.equal(await insert(["a", "b"], { ext: ["a"] }), "a n b");
});

test("Verbindungen einer anderen oder veralteten Ansicht gelten nicht", async () => {
  assert.equal(await insert(["a", "b"], { open: openPlaylist(["a", "b"], ["a"], "spotify:playlist:other") }), "a n b");
  assert.equal(await insert(["a", "b"], { open: openPlaylist(["a", "c"], ["a"]) }), "a n b");
});

test("sind alle Lücken verbunden, kommt der Song an ein Ende", async () => {
  assert.equal(await insert(["a", "b", "c"], { own: ["a", "b"] }), "n a b c");
});
