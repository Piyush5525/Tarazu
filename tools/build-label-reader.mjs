// Builds the label reader experiment V5.7 into .labs/label-reader/.
// The two models and the engine are large and stay outside Git. They are taken
// from a private folder and must have exactly these hashes. Where they come from:
//   models: RapidOCR 3.10.1 (PP-OCRv6 small), engine: npm onnxruntime-web 1.31.1
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const parts = process.env.TARAZU_V51_PARTS ?? "E:/Tarazu-private/v51-parts", out = ".labs/label-reader", from = "frontend/label-reader/";
const PARTS = {
  "find.onnx": "090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f",
  "read.onnx": "6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884",
  "ort.mjs": "30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3",
  "ort.wasm": "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
  "ort.wasm.min.mjs": "c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234",
};
mkdirSync(out, { recursive: true });
for (const [file, hash] of Object.entries(PARTS)) {
  const got = createHash("sha256").update(readFileSync(join(parts, file))).digest("hex");
  if (got !== hash) throw Error(file + " in " + parts + " is not the expected file");
  if (file !== "ort.wasm.min.mjs") copyFileSync(join(parts, file), join(out, file));
}
/** The characters are stored inside the reading model as "character" = one per line. */
const model = readFileSync(join(parts, "read.onnx")), key = Buffer.from("\n\tcharacter\x12");
let at = model.indexOf(key) + key.length, size = 0;
for (let shift = 0; ; shift += 7) { const b = model[at++]; size |= (b & 127) << shift; if (b < 128) break; }
const letters = model.subarray(at, at + size).toString("utf8").replace(/\n$/, "").split("\n");
if (letters.length !== 18708) throw Error("Unexpected character list: " + letters.length);
writeFileSync(join(out, "letters.json"), JSON.stringify(letters));

const options = { bundle: true, format: "esm", platform: "browser", target: "es2022", charset: "utf8", logLevel: "error", alias: { "onnxruntime-web/wasm": join(parts, "ort.wasm.min.mjs").replaceAll("\\", "/") } };
await build({ ...options, entryPoints: { app: from + "app.js", worker: from + "worker.js" }, outdir: out });
copyFileSync(from + "index.html", join(out, "index.html"));
const id = createHash("sha256");
for (const f of ["index.html", "app.js", "worker.js", "letters.json", ...Object.keys(PARTS).slice(0, 4)]) id.update(readFileSync(join(out, f)));
writeFileSync(join(out, "sw.js"), readFileSync(from + "sw.js", "utf8").replace("__BUILD__", id.digest("hex").slice(0, 12)));
console.log(out + " built, not part of the scanner lab");
