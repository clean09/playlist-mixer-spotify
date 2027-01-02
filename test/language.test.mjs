import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const src = new URL("../src/", import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, src), "utf8").replace(/\r\n/g, "\n");

// These files hold search words in other languages, or shader and CSS code with German comments.
const SKIP = new Set(["55-vorschlaege-mehr.js", "80-viz-kern.js", "82-viz-stile.js", "84-viz-themen.js", "65-css.js", "81-viz-webgl.js"]);

test("the texts of the app are in English", () => {
  for (const file of fs.readdirSync(src).filter((f) => f.endsWith(".js") && !SKIP.has(f))) {
    read(file).split("\n").forEach((line, i) => {
      if (/^\s*\["(drop|flicker|pulse|decode|float)", \//.test(line)) return; // title words the visualizer looks for, in several languages
      const code = line.replace(/(^|\s)\/\/.*$|\/\*.*?\*\//g, "").replace("Übergang abspielen", "");
      assert.doesNotMatch(code, /[äöüßÄÖÜ„]/, `${file}:${i + 1} looks like German text`);
    });
  }
});

// Spotify translates its own buttons, so the Mixer has to find them in every language.
for (const [lang, mix, play, dictionary] of [
  ["English", "Mix", "Play transition"],
  ["German", "Mixen", "Übergang abspielen"],
  ["French", "Mixer", "Lire la transition", true],
]) {
  test(`the Mixer buttons appear in Spotify's Mix view in ${lang}`, () => {
    const added = [];
    const row = { querySelector: () => null, querySelectorAll: () => [] };
    const button = (label) => ({
      getAttribute: () => label, className: "", insertAdjacentElement: () => added.push(label),
      parentElement: { ...row, parentElement: row, insertAdjacentElement: () => added.push(label) },
    });
    const buttons = [button("Shuffle"), button(mix), button(play), button("Play")];
    const ctx = vm.createContext({
      Spicetify: dictionary ? { Locale: { _dictionary: {
        "web-player.playlist-mixing.mix": mix,
        "web-player.playlist-mixing.tracklist-transition.play-transition": play,
      } } } : {},
      MIXER_ICON: "", state: { ownLists: [{ uri: "playlist" }] }, playlistFromPath: () => "playlist",
      document: { createElement: () => ({ addEventListener() {} }), querySelectorAll: () => buttons },
    });
    vm.runInContext(read("60-mix-ansicht.js"), ctx);
    ctx.injectMixUI();
    assert.deepEqual(added, [mix, play]);
  });
}
