import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

const SRC = "spotify:playlist:source";
const COPY = "spotify:playlist:copy";
const RECIPE = "recipe";
const own = { preset: { id: 4, type: 0 }, overlap: { durationBars: 4, startAMs: 1000, durationMs: 8000 } };

// Playlist a, b, c, in der jeder Song beim nächsten bleibt; nur a → b hat einen eigenen Übergang.
test("ein eigener Übergang steht in der Ansicht und kommt in die Kopie", async () => {
  const playlists = {
    [SRC]: ["a", "b", "c"].map((uri) => ({ uri, uid: "s-" + uri, formatListAttributes: uri === "a" ? { [RECIPE]: "1" } : {} })),
    [COPY]: [],
  };
  const transitions = { [`${SRC}|s-a|s-b`]: own };
  const ctx = vm.createContext({
    console, RECIPE, state: { missing: 0 },
    clone: (o) => JSON.parse(JSON.stringify(o)),
    esc: String,
    store: () => null,
    safe: (fn) => fn(),
    sleep: async () => {},
    pool: (list, _, fn) => Promise.all(list.map(fn)),
    withTimeout: (promise) => promise,
    trackFromItem: ({ uri }) => ({ uri }),
    MIX: {
      getMaxTransitionLength: async () => 30000,
      setMixState: async () => {},
      invalidateTransitionCache() {},
      getCustomTransitionForTrackPair: async (uri, _a, _b, { trackAUid, trackBUid }) => transitions[`${uri}|${trackAUid}|${trackBUid}`] ?? null,
      setTransitionForTrack: async (uri, uid, tr) => {
        const list = playlists[uri];
        transitions[`${uri}|${uid}|${list[list.findIndex((i) => i.uid === uid) + 1].uid}`] = tr;
      },
    },
    P: {
      RootlistAPI: { createPlaylist: async () => COPY },
      PlaylistAPI: {
        getContents: async (uri) => ({ items: playlists[uri] }),
        getMetadata: async () => ({ name: "Test" }),
        add: async (uri, uris) => { playlists[uri].push(...uris.map((u) => ({ uri: u, uid: "k-" + u }))); },
      },
    },
  });
  vm.runInContext(`${read("30-mix.js")}${read("40-playlists.js")}${read("70-oberflaeche.js")}
    globalThis.f = { loadSource, planAll, createMixedPlaylist, transitionInfo };`, ctx);

  await ctx.f.loadSource(SRC);
  const songs = ctx.state.src.items;
  songs.forEach((t, i) => { t.keepNext = songs[i + 1]?.uid ?? null; });
  ctx.state.ordered = songs;
  await ctx.f.planAll();

  const [first, second] = ctx.state.plan.map((p) => ctx.f.transitionInfo(p));
  assert.match(first, /eigener Übergang \(Fließend \(Melt\), 8\.0 s\)/);
  assert.match(second, /Spotify-Standard/);

  const result = await ctx.f.createMixedPlaylist("Kopie");
  assert.deepEqual({ ok: result.ok, skipped: result.skipped }, { ok: 1, skipped: 0 });
  assert.deepEqual(transitions[`${COPY}|k-a|k-b`], own);
  assert.equal(transitions[`${COPY}|k-b|k-c`], undefined);
});
