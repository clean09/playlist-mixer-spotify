import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../src/83-viz-oberflaeche.js", import.meta.url), "utf8");
const start = src.indexOf("  function vizTitleKeyword(");
const render = src.indexOf("  function vizRenderTitle(");
const end = src.indexOf("\n  // Titel in den freien Platz", render);
assert.ok(render >= 0 && end > render, "production title renderer not found");

function animation(title) {
  const heading = { dataset: {}, querySelectorAll: () => [] };
  const artist = {};
  const sandbox = {
    viz: { data: { title, artist: "Example artist" }, $v: (q) => q === ".pmx-viz-title" ? heading : q === ".pmx-viz-artist" ? artist : null },
    esc: String,
    vizFitTitle() {},
    clearInterval() {},
    setInterval() {},
    performance: { now: () => 0 },
  };
  vm.runInNewContext(src.slice(start >= 0 ? start : render, end) + "\nvizRenderTitle();", sandbox);
  return heading.dataset.anim;
}

test("title animation ignores embedded keyword substrings", () => {
  for (const title of ["Train", "Brain Damage", "Start Again", "Shotgun", "Daylighted", "Stardusty", "trains", "überrain", "flammenmeer", "rainbow"]) {
    assert.ok(["rise", "blur", "wave", "split"].includes(animation(title)), title);
  }
});

test("title animation keeps whole keywords and common inflections", () => {
  const cases = {
    Rain: "drop", Rainy: "drop", Falling: "drop", "Tränen": "drop",
    Fire: "flicker", Flames: "flicker", Flamme: "flicker", Flammen: "flicker", "Heiß": "flicker", Love: "pulse",
    "Fallin'": "drop", "Cryin’": "drop", "Rainin'": "drop", "Burnin'": "flicker",
    "Lovin'": "pulse", "Kissin'": "pulse", "Crushin'": "pulse",
    "Dreamin'": "float", "Flyin'": "float", "Orbitin'": "float",
    "Hearts": "pulse", "Midnight City": "decode", "2026": "decode", "2000s": "decode",
    Stars: "float", "Wolken": "float", "rain-fire": "drop",
    "LOVE!": "pulse", "vélo-rain": "drop",
  };
  for (const [title, expected] of Object.entries(cases)) {
    assert.equal(animation(title), expected, title);
  }
});
