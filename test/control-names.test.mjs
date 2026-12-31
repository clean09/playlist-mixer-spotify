import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

const between = (code, from, to) => code.slice(code.indexOf(from), code.indexOf(to));
const ui = read("70-oberflaeche.js"), mix = read("60-mix-ansicht.js"), kernel = read("00-kern.js");
const track = (name, extra = {}) => ({ uid: "uid:" + name, uri: "uri:" + name, name, image: "cover.jpg", artists: [{ name: "Band" }], ...extra });

// Zeichnet eine Ansicht und liefert ihr HTML.
function draw(view, state, stores = {}) {
  const none = { addEventListener() {}, scrollTop: 0 };
  const root = { innerHTML: "", querySelectorAll: () => [] };
  const ctx = vm.createContext({
    root, console, $: () => none, store: (key) => stores[key] ?? null, workingTracks: () => state.src.items,
    state: { ownLists: [], pool: [], reasons: [], ...state }, SUGG_MODES: { similar: "Ähnlich" }, bindSongArtistSearch() {}, safe() {},
    compose: () => ({ overlap: { startAMs: 0, startBMs: 0, durationMs: 8000 } }), presetName: String, PRESETS: { 1: {}, 2: {} },
    FX: { 0: "Kein Effekt" }, LOOPS: { 0: "Kein Loop" }, LOOP_DEF: {}, anchorOptions: () => [{ t: 1, end: 2, label: "Drop" }],
  });
  vm.runInContext(between(kernel, "  const esc =", "  const img =")
    + ui.slice(ui.indexOf("  const quoted =") >= 0 ? ui.indexOf("  const quoted =") : ui.indexOf("  const trackMeta ="), ui.indexOf("  function learnSummary()"))
    + between(ui, "  function renderReview()", "    const y = $(\".list\")?.scrollTop || 0;\n    root.innerHTML = html;") + "root.innerHTML = html; }\n"
    + mix.slice(mix.indexOf("  function modeTabs()"))
    + `\n${view}();`, ctx);
  return root.innerHTML;
}
const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, "g")) || [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const control = (html, data) => [...tags(html, "button"), ...tags(html, "select")].find((tag) => tag.includes(` ${data}`));

function checkNames(html) {
  const icons = html.match(/<button class="(?:ib|lb)[^>]*>/g);
  assert.ok(icons.length);
  const names = icons.map((tag) => attr(tag, "aria-label"));
  for (const [i, name] of names.entries()) assert.match(name ?? "", /„.+“/, icons[i]);
  assert.equal(new Set(names).size, names.length, "every name is unique");
  for (const tag of tags(html, "img")) assert.equal(attr(tag, "alt"), "", tag);
}

test("review list: buttons name the song and tell keep from reject", () => {
  const html = draw("renderReview", { candidates: [
    { track: track('Night "Drive"'), reasons: new Set(), accepted: true }, { track: track("Other"), reasons: new Set(), accepted: false },
  ] });
  checkNames(html);
  assert.equal(attr(control(html, 'data-yes="0"'), "aria-label"), "„Night &quot;Drive&quot;“ behalten");
  assert.deepEqual(["yes", "no"].map((x) => attr(control(html, `data-${x}="0"`), "aria-pressed")), ["true", "false"]);
  assert.deepEqual(["yes", "no"].map((x) => attr(control(html, `data-${x}="1"`), "aria-pressed")), ["false", "true"]);
});

test("existing playlist: pin and link expose their state", () => {
  const items = [track("One"), track("Two"), track("Three")];
  const src = { uri: "pl", name: "Mix", items, keepPos: new Set(["uid:One"]), keepLink: new Set(["uid:Two"]), removed: new Set(), confirmRm: "uid:Three" };
  const html = draw("renderExisting", { mode: "existing", src, songSugg: [{ track: track("New"), reasons: new Set() }] });
  checkNames(html);
  assert.deepEqual([0, 1].map((i) => attr(control(html, `data-pin="${i}"`), "aria-pressed")), ["true", "false"]);
  assert.deepEqual([0, 1].map((i) => attr(control(html, `data-link="${i}"`), "aria-pressed")), ["false", "true"]);
  assert.match(attr(control(html, 'data-rm="2"'), "aria-label"), /^Entfernen\?/);
});

test("new songs: buttons name the song or the playlist", () => {
  const html = draw("renderPending", { mode: "pending" }, {
    pending: [{ pl: "pl", plName: "Mix", track: track("One") }, { pl: "pl", plName: "Mix", track: track("Two") }],
    watches: { pl: { name: "Mix", mode: "ask" } },
  });
  checkNames(html);
});

test("mix view: every menu says what it changes and between which songs", () => {
  const plan = { presetId: 1, fxId: 0, loopStyle: 0, beat: true, quality: 80, cand: { bars: 8, both: 0, vo: 0 } };
  const html = draw("renderMix", { mode: "new", ordered: [track("One"), track("Two"), track("Three")], plan: [plan, { ...plan }] });
  checkNames(html);
  const names = tags(html, "select").map((tag) => attr(tag, "aria-label"));
  assert.equal(names.length, 12);
  for (const name of names) assert.match(name ?? "", /^.+: „.+“ → „.+“$/);
  assert.equal(new Set(names).size, names.length);
});
