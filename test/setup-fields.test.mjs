import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Zeichnet „Neue Playlist“ in ein kleines Ersatz-DOM, das nur Felder und Reiter kennt.
function setupPage(state) {
  let controls = new Map(), tabs = [];
  const element = (extra) => ({ value: "", handlers: {}, addEventListener(type, fn) { this.handlers[type] = fn; }, setAttribute() {}, removeAttribute() {}, querySelectorAll: () => [], ...extra });
  const unescape = (s) => s.replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const root = {
    set innerHTML(html) {
      controls = new Map(Array.from(html.matchAll(/<(\w+)([^>]*?)\bid="([^"]+)"([^>]*)>/g), ([tag, name, a, id, b]) => {
        const attrs = a + b;
        let value = unescape(attrs.match(/\bvalue="([^"]*)"/)?.[1] ?? "");
        if (name === "select") {
          const options = html.slice(html.indexOf(tag)).split("</select>")[0].match(/<option[^>]*>/g) || [];
          value = (options.find((o) => /\sselected/.test(o)) || options[0]).match(/value="([^"]*)"/)[1];
        }
        return ["#" + id, element({ id, value, checked: /\schecked/.test(attrs) })];
      }));
      tabs = Array.from(html.matchAll(/data-mode="(\w+)"/g), ([, mode]) => element({ dataset: { mode } }));
    },
    querySelector: (selector) => controls.get(selector) ?? null,
    querySelectorAll: (selector) => (selector === "[data-mode]" ? tabs : []),
  };
  const ctx = vm.createContext({
    state, root, esc, document: {}, store: () => null, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), learnSummary: () => "",
    $: (selector) => root.querySelector(selector), bindSearchList: () => () => {}, renderExisting() {}, renderPending() {},
  });
  const ui = read("70-oberflaeche.js"), mix = read("60-mix-ansicht.js");
  vm.runInContext(mix.slice(mix.indexOf("  function modeTabs()"), mix.indexOf("  function renderExisting()"))
    + ui.slice(ui.indexOf("  function renderSetup()"), ui.indexOf("  function renderReview()"))
    + "\nfunction render() { renderSetup(); }\nrenderSetup();", ctx);
  return { field: (id) => root.querySelector("#pmx-" + id), open: (mode) => tabs.find((t) => t.dataset.mode === mode).handlers.click() };
}

test("switching tabs keeps everything entered for a new playlist", () => {
  const state = { mode: "new", theme: "", name: "", count: 30, energyMode: "rise", maxPerArtist: 3, themeMix: 50, depth: 20, bpmMode: "fit", lenPref: "balanced", artistFilter: "all", seeds: [], artistSugg: null };
  const page = setupPage(state);
  const typed = { theme: 'Autumn "24" <b>', name: "My Mix", count: "60", energy: "steady", maxart: "5", ratio: "80", depth: "60", bpm: "strict", len: "long", afilter: "new" };
  for (const [id, value] of Object.entries(typed)) page.field(id).value = value;
  page.field("public").checked = true;

  for (const other of ["pending", "existing"]) {
    page.open(other);
    assert.equal(state.mode, other);
    state.mode = "new"; // zurück auf „Neue Playlist“
    page.open("new");
    for (const [id, value] of Object.entries(typed)) assert.equal(page.field(id).value, value, id);
    assert.equal(page.field("public").checked, true);
  }
});
