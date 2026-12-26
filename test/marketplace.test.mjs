// The Spicetify Marketplace reads manifest.json from the repo root. A wrong path would remove the extension from the list.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const root = new URL("../", import.meta.url);

test("manifest.json has every field the Marketplace needs and its files exist", () => {
  const m = JSON.parse(fs.readFileSync(new URL("manifest.json", root), "utf8"));
  for (const key of ["name", "description", "preview", "main", "readme"]) assert.ok(m[key]?.trim(), key);
  for (const key of ["preview", "main", "readme"]) assert.ok(fs.existsSync(new URL(m[key], root)), m[key]);
});
