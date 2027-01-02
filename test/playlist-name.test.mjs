import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (path) => fs.readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("mixing an existing playlist keeps the new playlist draft name", async () => {
  const state = {
    name: "Winterabend", theme: "", mode: "existing", target: "copy",
    src: { name: "Herbst" }, ordered: [], plan: [], depth: 5,
  };
  const handlers = {};
  const element = (selector) => ({
    addEventListener: (event, fn) => { handlers[selector + event] = fn; },
  });
  const root = { querySelector: element, querySelectorAll: () => [] };
  let createdName;
  const ctx = vm.createContext({
    state, fakeRoot: root, $: element, esc: String, console, setTimeout() {},
    saveOpts() {}, workingTracks: () => [], setBusy() {}, pool: async () => {},
    features() {}, analyzeTracks: async () => {}, optimizeMix: async () => [],
    sourceConstraints: () => ({}), planAll: async () => {}, render() {},
    createMixedPlaylist: async (name) => { createdName = name; return { pl: "playlist", ok: 0 }; },
    notify() {}, closeModal() {}, idOf: String, P: { History: { push() {} } },
  });
  const existing = read("src/60-mix-ansicht.js");
  const start = existing.indexOf('$("#pmx-remix").addEventListener');
  const end = existing.indexOf("\n  }\n", start);
  assert.ok(start >= 0 && end > start);
  vm.runInContext("const src = state.src;\n" + existing.slice(start, end), ctx);
  await handlers["#pmx-remixclick"]();
  assert.equal(state.step, "mix");
  assert.equal(state.name, "Winterabend");

  vm.runInContext(read("src/70-oberflaeche.js") + "\nroot = fakeRoot; renderMix();", ctx);
  await handlers["#pmx-createclick"]();
  assert.equal(createdName, "Herbst (Mix)");
  assert.equal(state.name, "Winterabend");
});
