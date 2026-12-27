// V4: checks training photo ZIPs exported by the lab and plans a fair split.
// Reads only. Photos are never changed, moved, copied or uploaded; the report
// holds no pictures. Trains nothing.
//   node tools/dataset.mjs <folder with ZIPs> [--labels labels.json] [--out report.json]
// labels.json (optional, made by a person) adds facts per photo:
//   { "<session>#<attempt>": { "visible": "whole"|"part"|"no", "legible": true,
//     "family": "...", "device": "...", "synthetic": false, "box": [x,y,w,h] } }
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { strFromU8, unzipSync } from "fflate";

export const checkDigitOk = (d) => /^(\d{8}|\d{12,14})$/.test(d) && [...d].reverse().reduce((s, c, i) => s + +c * (i % 2 ? 3 : 1), 0) % 10 === 0;
export const symbologyOf = (d) => ({ 8: "EAN-8", 12: "UPC-A", 13: "EAN-13", 14: "ITF-14" })[d?.length] ?? null;

/** 8-bit RGB or RGBA PNG, as the lab writes them. */
export function readPng(bytes) {
  const b = Buffer.from(bytes);
  if (b.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw Error("not a PNG");
  let w, h, type, o = 8;
  const parts = [];
  while (o < b.length) {
    const n = b.readUInt32BE(o), kind = b.toString("latin1", o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n);
    if (kind === "IHDR") {
      [w, h, type] = [d.readUInt32BE(0), d.readUInt32BE(4), d[9]];
      if (d[8] !== 8 || ![2, 6].includes(type) || d[12]) throw Error("unsupported PNG");
    } else if (kind === "IDAT") parts.push(d);
    o += n + 12;
  }
  const c = type === 6 ? 4 : 3, row = w * c, raw = inflateSync(Buffer.concat(parts)), p = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= c ? p[y * row + x - c] : 0, u = y ? p[(y - 1) * row + x] : 0, q = x >= c && y ? p[(y - 1) * row + x - c] : 0;
      const z = a + u - q, A = Math.abs(z - a), B = Math.abs(z - u), C = Math.abs(z - q);
      p[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, u, (a + u) >> 1, A <= B && A <= C ? a : B <= C ? u : q][filter];
    }
  }
  return { w, h, c, p };
}
/** 64 bits that stay nearly the same when a photo is nearly the same. */
export function lookHash({ w, h, c, p }) {
  const cell = (cx, cy) => {
    let s = 0, n = 0;
    for (let y = Math.floor((cy * h) / 8); y < ((cy + 1) * h) / 8; y += 3) for (let x = Math.floor((cx * w) / 9); x < ((cx + 1) * w) / 9; x += 3, n++) { const i = (y * w + x) * c; s += p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29; }
    return s / n;
  };
  let bits = "";
  for (let y = 0; y < 8; y++) { const r = Array.from({ length: 9 }, (_, x) => cell(x, y)); for (let x = 0; x < 8; x++) bits += r[x] > r[x + 1] ? 1 : 0; }
  return bits;
}
export const distance = (a, b) => [...a].filter((v, i) => v !== b[i]).length;

/** What went wrong, kept apart. "Not decoded" needs a person who saw the bars. */
export function failureOf(s, label = {}) {
  if (s.lookup?.status && label.family && s.lookup.productOpened && label.product && s.lookup.productOpened !== label.product) return "wrong product link";
  if (s.digits) return s.expected === "NONE" ? (s.scene === "Two packets" ? "one of two packets selected" : "code where none was expected") : !s.expected ? "not scored" : (s.gtin14 ?? s.digits) === s.expected.padStart(14, "0") || s.digits === s.expected ? null : "wrong digits";
  if (s.decision === "multiple" || (s.stats?.multiple && !s.stats?.candidate)) return "several codes";
  if (s.expected === "NONE") return null;
  if (s.stats?.["validation rejected"] && !s.stats?.candidate) return "rejected by validation";
  if (s.stats?.candidate) return "too few frames agreed";
  if (label.visible === "no") return "no barcode in the picture";
  if (label.visible === "part") return "barcode cut off";
  if (label.visible === "whole") return label.legible === false ? "barcode not legible" : "barcode visible, not decoded";
  return "nothing read, cause not labelled";
}
/** Problems with one sample's facts. */
export function problemsOf(s, label = {}) {
  const out = [];
  if (typeof s.expected !== "string" && s.expected !== null) out.push("digits must be text, or leading zeros are lost");
  else if (s.expected && s.expected !== "NONE" && !checkDigitOk(s.expected)) out.push("typed digits have a wrong check digit");
  if (label.box && !(label.box.length === 4 && label.box.every((v) => Number.isFinite(v) && v >= 0) && label.box[0] + label.box[2] <= s.width && label.box[1] + label.box[3] <= s.height)) out.push("box is outside the picture");
  if (!s.scene) out.push("condition missing");
  return out;
}
/**
 * Photos that share a session, a product family or a look stay together, else
 * a test would only show that the same picture was remembered. A share below
 * `minGroups` independent groups cannot be judged, and no split is invented.
 */
export function planSplit(samples, { minGroups = 5, near = 6 } = {}) {
  const up = samples.map((_, i) => i), root = (i) => (up[i] === i ? i : (up[i] = root(up[i]))), join2 = (a, b) => (up[root(a)] = root(b));
  const by = new Map();
  samples.forEach((s, i) => {
    for (const k of ["s:" + s.session, s.family && "f:" + s.family, s.source && "o:" + s.source].filter(Boolean)) by.has(k) ? join2(i, by.get(k)) : by.set(k, i);
    for (let j = 0; j < i; j++) if (s.look && samples[j].look && distance(s.look, samples[j].look) <= near) join2(i, j);
  });
  const groups = new Map();
  samples.forEach((s, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), i]));
  const real = [...groups.values()].filter((g) => g.some((i) => !samples[i].synthetic));
  if (real.length < minGroups) return { possible: false, groups: real.length, reason: `only ${real.length} independent group(s) of real photos, at least ${minGroups} needed` };
  // The order comes from the content, so the same photos always split the same.
  const order = [...groups.values()].map((g) => ({ g, key: createHash("sha256").update(g.map((i) => samples[i].id).sort().join()).digest("hex") })).sort((a, b) => (a.key < b.key ? -1 : 1));
  const parts = samples.map(() => "development"), want = Math.max(1, Math.round(real.length * 0.3));
  let unseen = 0;
  for (const { g } of order) if (unseen < want && g.every((i) => !samples[i].synthetic)) { for (const i of g) parts[i] = "unseen"; unseen++; }
  return { possible: true, groups: real.length, parts };
}

export function inspect(zips, labels = {}) {
  const samples = [], problems = [], hashes = new Map();
  for (const { name, bytes } of zips) {
    const z = unzipSync(bytes);
    if (!z["manifest.json"]) { problems.push({ file: name, problem: "no manifest" }); continue; }
    const m = JSON.parse(strFromU8(z["manifest.json"]));
    for (const s of m.samples) {
      const id = m.session + "#" + s.attempt, label = labels[id] ?? {}, image = z[s.file];
      if (samples.some((x) => x.id === id)) { problems.push({ id, problem: "same attempt exported again, counted once" }); continue; }
      for (const problem of problemsOf(s, label)) problems.push({ id, problem });
      if (!image) { problems.push({ id, problem: "photo missing" }); continue; }
      const sha = createHash("sha256").update(image).digest("hex");
      if (hashes.has(sha)) problems.push({ id, problem: "identical photo as " + hashes.get(sha) });
      hashes.set(sha, id);
      let look = null;
      try {
        const png = readPng(image);
        if (png.w !== s.width || png.h !== s.height) problems.push({ id, problem: "photo size differs from the manifest" });
        look = lookHash(png);
      } catch (e) { problems.push({ id, problem: "photo unreadable: " + e.message }); }
      const digits = s.expected && s.expected !== "NONE" ? s.expected : null;
      samples.push({
        id, zip: name, session: m.session, look, sha,
        expected: s.expected, symbology: symbologyOf(digits), condition: s.scene,
        family: label.family ?? digits, device: label.device ?? null, visible: label.visible ?? null,
        box: label.box ?? null, synthetic: label.synthetic === true, failure: failureOf(s, label),
      });
    }
  }
  const near = [];
  samples.forEach((a, i) => samples.slice(i + 1).forEach((b) => a.look && b.look && a.sha !== b.sha && distance(a.look, b.look) <= 6 && near.push([a.id, b.id])));
  return { samples, problems, nearlySame: near, split: planSplit(samples) };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2], option = (n) => { const i = process.argv.indexOf("--" + n); return i < 0 ? null : process.argv[i + 1]; };
  if (!dir) throw Error("Give the folder that holds the training ZIPs");
  const find = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? find(join(d, e.name)) : /^tarazu-training.*\.zip$/.test(e.name) ? [join(d, e.name)] : []));
  const r = inspect(find(dir).map((f) => ({ name: f.slice(dir.length + 1), bytes: readFileSync(f) })), option("labels") ? JSON.parse(readFileSync(option("labels"), "utf8")) : {});
  if (option("out")) writeFileSync(option("out"), JSON.stringify(r, null, 1));
  const count = (k) => { const c = {}; for (const s of r.samples) c[s[k] ?? "-"] = (c[s[k] ?? "-"] ?? 0) + 1; return c; };
  console.log(r.samples.length + " photos,", new Set(r.samples.map((s) => s.session)).size + " sessions,", new Set(r.samples.map((s) => s.family).filter(Boolean)).size + " labelled products");
  for (const k of ["condition", "symbology", "failure"]) console.log(k, count(k));
  const p = {}; for (const { problem } of r.problems) p[problem.replace(/ as .*/, "")] = (p[problem.replace(/ as .*/, "")] ?? 0) + 1;
  console.log("problems", p, "| nearly the same photo:", r.nearlySame.length, "pairs");
  console.log("split", r.split.possible ? { groups: r.split.groups, unseen: r.split.parts.filter((x) => x === "unseen").length } : r.split);
}
