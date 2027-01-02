import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

const between = (code, from, to) => code.slice(code.indexOf(from), code.indexOf(to));
const ui = read("70-oberflaeche.js"), mix = read("60-mix-ansicht.js"), kernel = read("00-kern.js");
const track = (name, extra = {}) => ({ uid: "uid:" + name, uri: "uri:" + name, name, image: "cover.jpg", artists: [{ name: "Band" }], ...extra });

// Kleines DOM: liest das HTML der Ansichten und kennt nur die Selektoren, die sie benutzen.
class Element {
  constructor(tag, attributes = [], parent = null) { Object.assign(this, { tag, attributes, parent, children: [], handlers: {}, scrollTop: 0, scrolled: 0 }); }
  getAttribute(name) { return this.attributes.find((a) => a.name === name)?.value ?? null; }
  get id() { return this.getAttribute("id") ?? ""; }
  get disabled() { return this.getAttribute("disabled") !== null; }
  get classList() { return { contains: (name) => (this.getAttribute("class") ?? "").split(/\s+/).includes(name) }; }
  get dataset() { return new Proxy({}, { get: (_, key) => this.getAttribute("data-" + key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())) ?? undefined }); }
  get firstElementChild() { return this.children[0] ?? null; }
  get all() { return this.children.flatMap((child) => [child, ...child.all]); }
  matches(selector) {
    return selector.split(",").some((part) => {
      const steps = part.trim().split(/\s+/), last = steps.pop();
      const own = [...last.matchAll(/^\w+|#[\w-]+|\.[\w-]+|\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([text, name, value]) =>
        text[0] === "#" ? this.id === text.slice(1) : text[0] === "." ? this.classList.contains(text.slice(1))
          : text[0] === "[" ? this.getAttribute(name) !== null && (value === undefined || this.getAttribute(name) === value) : this.tag === text);
      return own && (!steps.length || !!this.parent?.closest(steps.join(" ")));
    });
  }
  closest(selector) { return this.matches(selector) ? this : this.parent?.closest?.(selector) ?? null; }
  contains(el) { for (; el; el = el.parent) if (el === this) return true; return false; }
  querySelectorAll(selector) { return this.all.filter((el) => el.matches(selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type, fn) { this.handlers[type] = fn; }
  focus(options) { assert.equal(options?.preventScroll, true); this.document.activeElement = this; }
  scrollIntoView() { this.scrolled += 1; }
  get document() { let el = this; while (el.parent) el = el.parent; return el.owner; }
  set innerHTML(html) {
    if (this.contains(this.document.activeElement)) this.document.activeElement = this.document.body;
    this.children = [];
    let at = this;
    for (const [, close, tag, attrs] of html.matchAll(/<(\/?)(\w+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>/g)) {
      if (close) { while (at !== this && at.tag !== tag) at = at.parent; if (at !== this) at = at.parent; continue; }
      const el = new Element(tag, Array.from(attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g), ([, name, value = ""]) => ({ name, value })), at);
      at.children.push(el);
      if (!["img", "input", "br"].includes(tag)) at = el;
    }
  }
}

function app(state) {
  const document = {};
  document.body = Object.assign(new Element("body"), { owner: document });
  document.activeElement = document.body;
  const root = new Element("div", [], document.body);
  document.body.children.push(root);
  const timers = [];
  const ctx = vm.createContext({
    document, console, state: { ownLists: [{ uri: "pl", name: "Mix" }], pool: [], busy: "", artistSugg: null, seeds: [], ...state },
    setTimeout: (fn) => timers.push(fn), store: () => null, notify() {}, updateBadge() {}, workingTracks: () => state.src.items,
    SUGG_MODES: { similar: "Ähnlich" }, bindSongArtistSearch() {}, safe: async (fn) => fn(), artistWishes: () => [],
    removeTrackSmart: async (_uri, t) => state.src.items.splice(state.src.items.indexOf(t), 1), loadSource: async () => {},
    compose: () => ({ overlap: { startAMs: 0, startBMs: 0, durationMs: 8000 } }), presetName: String, PRESETS: { 1: {}, 2: {} }, applyPreset: async () => {},
    FX: { 0: "Kein Effekt", 1: "Echo" }, LOOPS: { 0: "Kein Loop" }, LOOP_DEF: {}, anchorOptions: () => [{ t: 1, end: 2, label: "Drop" }],
    planAt: async () => ({ ...plan }), testRoot: root,
  });
  vm.runInContext(between(kernel, "  const esc =", "  const img =") + ui.slice(0, ui.indexOf("  function learnSummary()"))
    + between(ui, "  function renderReview()", "    $(\"#pmx-reopt\")") + "}\n" + mix.slice(mix.indexOf("  function modeTabs()"))
    + "\nfunction renderSetup() { return state.mode === 'existing' ? renderExisting() : renderPending(); }\nroot = testRoot; globalThis.api = { render, setBusy };", ctx);
  const settle = async () => { for (let i = 0; i < 5; i += 1) { timers.splice(0).forEach((fn) => fn()); await new Promise((resolve) => setImmediate(resolve)); } };
  const find = (selector) => root.querySelector(selector);
  return {
    document, state: ctx.state, find, settle, busy: ctx.api.setBusy,
    list: () => find(".list"),
    start: async () => { ctx.api.render(); await settle(); },
    async use(selector, type = "click", value) {
      const el = find(selector);
      assert.ok(el, selector);
      document.activeElement = el;
      el.value = value;
      await el.handlers[type]({ target: el });
      await settle();
      assert.notEqual(document.activeElement, el, "the view was drawn again");
    },
    focused(selector) {
      assert.ok(find(selector), selector);
      const now = document.activeElement;
      assert.equal(now, find(selector), `focus is on <${now.tag} ${now.attributes.map((a) => `${a.name}="${a.value}"`).join(" ")}>`);
    },
  };
}
const plan = { presetId: 1, fxId: 0, loopStyle: 0, beat: true, quality: 80, cand: { bars: 8, both: 0, vo: 0 } };

test("review list: the pressed button keeps the focus and the list its place", async () => {
  const page = app({ step: "review", mode: "new", candidates: ["One", "Two", "Three"].map((name) => ({ track: track(name), reasons: new Set(), accepted: true })) });
  await page.start();
  assert.equal(page.document.activeElement, page.document.body, "nothing takes the focus by itself");
  page.list().scrollTop = 120;
  await page.use('[data-no="1"]');
  page.focused('[data-no="1"]');
  assert.equal(page.list().scrollTop, 120);
  await page.use('[data-yes="1"]');
  page.focused('[data-yes="1"]');
});

const existing = () => {
  const items = ["One", "Two", "Three"].map((name) => track(name));
  return app({ step: "setup", mode: "existing", src: { uri: "pl", name: "Mix", items, keepPos: new Set(), keepLink: new Set(), removed: new Set() } });
};

test("existing playlist: pin, link and remove keep the focus", async () => {
  const page = existing();
  await page.start();
  await page.use('[data-pin="1"]');
  page.focused('[data-pin="1"]');
  await page.use('[data-link="1"]');
  page.focused('[data-link="1"]');
  page.list().scrollTop = 80;
  await page.use('[data-rm="2"]'); // fragt erst nach
  page.focused('[data-rm="2"]');
  await page.use('[data-rm="2"]'); // entfernt den letzten Song, mit der Anzeige „busy“ dazwischen
  page.focused('[data-rm="1"]');
  assert.equal(page.list().scrollTop, 80);
});

test("mix view: the focus follows a moved song and stays on a changed menu", async () => {
  const page = app({ step: "mix", mode: "new", ordered: ["One", "Two", "Three"].map((name) => track(name)), plan: [{ ...plan }, { ...plan }] });
  await page.start();
  await page.use('[data-up="2"]');
  page.focused('[data-up="1"]');
  assert.equal(page.document.activeElement.scrolled, 1);
  await page.use('[data-up="1"]');
  page.focused('[data-down="0"]'); // „nach oben“ geht ganz oben nicht mehr
  assert.deepEqual(Array.from(page.state.ordered, (t) => t.name), ["Three", "One", "Two"]);
  await page.use('[data-tr="1"] [data-preset]', "change", "2");
  page.focused('[data-tr="1"] [data-preset]');
  await page.use('[data-tr="0"] [data-anc="in"]', "change", "1|2");
  page.focused('[data-tr="0"] [data-anc="in"]');
});

test("tabs keep the focus, and focus outside the app is left alone", async () => {
  const page = existing();
  await page.start();
  await page.use('[data-mode="pending"]');
  page.focused('[data-mode="pending"]');
  const elsewhere = new Element("input", [], page.document.body);
  page.busy("Lade …");
  await page.settle();
  page.document.activeElement = elsewhere;
  page.busy("");
  await page.settle();
  assert.equal(page.document.activeElement, elsewhere);
});
