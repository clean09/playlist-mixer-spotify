import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

const kernel = read("00-kern.js");
const songKeyCode = kernel.slice(kernel.indexOf("  const songKey ="), kernel.indexOf("  // bricht nach ms ab"));
const song = (uri, name, artist = "Band X") => ({ uri, name, artists: [{ uri: "artist:" + artist, name: artist }] });

// Sammelt Kandidaten für eine neue Playlist aus erfundenen Playlists zum Thema und erfundenem Radio.
async function collect({ seeds = [], theme = "", lists = [], radio = [] }) {
  const ctx = vm.createContext({
    state: { seeds, theme, rejected: new Set(), count: 30, themeMix: 50, bpmMode: "fit" },
    pool: async (items, _n, fn) => { for (const x of items) await fn(x); },
    safe: async (fn) => fn(), features: async () => {},
    radioTracks: async () => radio, artistInfo: async () => ({ top: [], related: [] }),
    search: async () => ({ tracks: [], artists: [], playlists: lists.map((_, i) => ({ uri: String(i) })) }),
    playlistTracks: async (i) => lists[i],
  });
  vm.runInContext(songKeyCode + read("20-vorschlaege.js") + "\nglobalThis.run = async () => pickDiverse(await collectCandidates(), 30).picked;", ctx);
  return Array.from(await ctx.run(), (c) => c.track.uri);
}

test("a new playlist gets one version of each song, the best ranked one", async () => {
  const album = song("album", "Night Drive"), other = song("other", "Other");
  const uris = await collect({
    theme: "Night",
    lists: [[song("remaster", "Night Drive - Remastered"), album, other], [album, other], [album, other, song("single", "Night Drive")], [album]],
  });
  assert.deepEqual(uris.sort(), ["album", "other"]);
});

test("a song seed does not come back as another version", async () => {
  const seed = { type: "track", uri: "seed", name: "Night Drive", artists: [{ name: "Band X" }] };
  const radio = [song("seed", "Night Drive"), song("live", "Night Drive (Live)"), song("other", "Other")];
  assert.deepEqual(await collect({ seeds: [seed], radio }), ["other"]);
});

test("the same title by different artists stays, and both sources share one version", async () => {
  const seed = { type: "track", uri: "seed", name: "Seed", artists: [{ name: "Band X" }] };
  const uris = await collect({
    seeds: [seed], theme: "Night",
    radio: [song("x-single", "Night Drive"), song("y", "Night Drive", "Band Y")],
    lists: [[song("x-album", "Night Drive"), song("z", "Night Drive", "Band Z")]],
  });
  assert.equal(uris.filter((uri) => uri.startsWith("x-")).length, 1);
  assert.ok(uris.includes("y") && uris.includes("z"));
});
