import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

test("Every suggestion language has a German display name", () => {
  const source = fs.readFileSync(new URL("../src/55-vorschlaege-mehr.js", import.meta.url), "utf8");
  const declarations = source.match(/const LANG_OF = \{[^}]*\};\s*const LANG_NAME = \{[^}]*\};/);
  assert.ok(declarations, "Production LANG_OF and LANG_NAME declarations not found");
  const { LANG_OF, LANG_NAME } = vm.runInNewContext(declarations[0] + "\n({ LANG_OF, LANG_NAME })");

  const codes = new Set(Object.values(LANG_OF));
  const missing = [...codes].filter((code) =>
    !Object.hasOwn(LANG_NAME, code) || typeof LANG_NAME[code] !== "string" || !LANG_NAME[code].trim()
  );
  assert.deepEqual(missing, [], `Missing or empty language names: ${missing.join(", ")}`);

  const expected = {
    sv: "Schwedisch", no: "Norwegisch", da: "Dänisch", ru: "Russisch",
    el: "Griechisch", ro: "Rumänisch", ar: "Arabisch"
  };
  for (const [code, name] of Object.entries(expected)) {
    assert.equal(LANG_NAME[code], name, `Incorrect German name for ${code}`);
  }
});
