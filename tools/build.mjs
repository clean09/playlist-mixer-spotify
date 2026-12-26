// Builds playlistMixer.js from the parts in src/ (Spicetify needs a single file).
//   node tools/build.mjs           join src/*.js in order → playlistMixer.js
//   node tools/build.mjs --check   only check that playlistMixer.js matches src/ (exit code 1 if not)
// The parts are slices of one big function, not modules of their own:
// order = file name. Only edit src/, never playlistMixer.js itself.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src"), OUT = path.join(ROOT, "playlistMixer.js");

export const files = () => fs.readdirSync(SRC).filter((f) => /^\d\d-.*\.js$/.test(f)).sort();
export const joined = () => files().map((f) => fs.readFileSync(path.join(SRC, f), "utf8")).join("");

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  if (process.argv.includes("--check")) {
    const same = fs.existsSync(OUT) && joined() === fs.readFileSync(OUT, "utf8");
    console.log(same ? "playlistMixer.js matches src/" : "playlistMixer.js differs from src/ (edited by hand?)");
    process.exit(same ? 0 : 1);
  }
  const out = joined();
  fs.writeFileSync(OUT, out);
  console.log(`playlistMixer.js built: ${files().length} parts, ${out.split("\n").length - 1} lines`);
}
