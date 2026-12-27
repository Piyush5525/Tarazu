// Made-up photos only.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { strToU8, zipSync } from "fflate";
import { checkDigitOk, failureOf, inspect, planSplit, readPng } from "../tools/dataset.mjs";
/** A small PNG; `seed` decides what it looks like, `nudge` changes one pixel. */
function png(seed, nudge = 0, w = 36, h = 32) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = ((((x / 12) | 0) + 1) * (((y / 4) | 0) + 3) * seed * 2654435761) >>> 24;
  raw[5] = (raw[5] + nudge) & 255;
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4, "latin1"); d.copy(b, 8); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return new Uint8Array(Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}
const zip = (session, list) => ({
  name: session + ".zip",
  bytes: zipSync({ "manifest.json": strToU8(JSON.stringify({ version: 1, session, samples: list.map((s, i) => ({ attempt: i + 1, scene: "Normal", expected: "8909081007224", digits: null, stats: { "no decode": 9 }, width: 36, height: 32, file: `frames/${i}.png`, ...s.facts })) })), ...Object.fromEntries(list.map((s, i) => [`frames/${i}.png`, s.image])) }),
});
test("digits: text with a right check digit, zeros kept", () => {
  assert.ok(checkDigitOk("8909081007224") && checkDigitOk("036000291452") && checkDigitOk("90162602"));
  assert.ok(!checkDigitOk("8909081007225") && !checkDigitOk("36000291452"));
  const { problems } = inspect([zip("a", [{ image: png(3), facts: { expected: 8909081007224 } }, { image: png(4), facts: { expected: "8909081007225" } }])]);
  assert.match(problems[0].problem, /must be text/);
  assert.match(problems[1].problem, /check digit/);
});
test("repeated and nearly repeated photos are found", () => {
  const r = inspect([zip("a", [{ image: png(5) }, { image: png(5) }, { image: png(5, 9) }, { image: png(77) }]), zip("a", [{ image: png(5) }])]);
  assert.equal(r.samples.length, 4);
  assert.equal(r.problems.filter((p) => /identical/.test(p.problem)).length, 1);
  assert.equal(r.problems.filter((p) => /exported again/.test(p.problem)).length, 1);
  assert.ok(r.nearlySame.length >= 1);
});
test("broken and mismatched photos are reported", () => {
  const r = inspect([zip("a", [{ image: new Uint8Array([1, 2]) }, { image: png(8), facts: { width: 99 } }])]);
  assert.match(r.problems[0].problem, /unreadable/);
  assert.match(r.problems[1].problem, /size differs/);
  assert.equal(readPng(png(8)).w, 36);
});
test("failure kinds stay apart", () => {
  const s = { expected: "8909081007224", digits: null, gtin14: null, stats: { "no decode": 5 } };
  assert.equal(failureOf(s), "nothing read, cause not labelled");
  assert.equal(failureOf(s, { visible: "whole", legible: true }), "barcode visible, not decoded");
  assert.equal(failureOf(s, { visible: "part" }), "barcode cut off");
  assert.equal(failureOf(s, { visible: "no" }), "no barcode in the picture");
  assert.equal(failureOf({ ...s, stats: { "validation rejected": 2 } }), "rejected by validation");
  assert.equal(failureOf({ ...s, stats: { candidate: 1, "no decode": 4 } }), "too few frames agreed");
  assert.equal(failureOf({ ...s, decision: "multiple" }), "several codes");
  assert.equal(failureOf({ ...s, digits: "90162602", gtin14: "00000090162602" }), "wrong digits");
  assert.equal(failureOf({ ...s, digits: "8909081007224", gtin14: "08909081007224" }), null);
  assert.equal(failureOf({ ...s, digits: "1", gtin14: "08909081007224", lookup: { status: "LINKED", productOpened: "can" } }, { family: "x", product: "chips" }), "wrong product link");
});
test("related photos never end up on both sides", () => {
  const list = Array.from({ length: 60 }, (_, i) => ({ id: "p" + i, session: "s" + (i % 30), family: "f" + (i % 10), synthetic: false }));
  const r = planSplit(list);
  assert.equal(r.possible, true);
  for (const k of ["session", "family"]) for (const v of new Set(list.map((s) => s[k]))) assert.equal(new Set(list.map((s, i) => (s[k] === v ? r.parts[i] : null)).filter(Boolean)).size, 1);
  assert.ok(r.parts.includes("unseen") && r.parts.includes("development"));
  assert.deepEqual(planSplit(list).parts, r.parts);
});
test("made-up photos never count as unseen real ones", () => {
  const list = Array.from({ length: 40 }, (_, i) => ({ id: "p" + i, session: "s" + i, family: "f" + i, synthetic: i % 2 === 0 }));
  const r = planSplit(list);
  assert.ok(list.every((s, i) => !s.synthetic || r.parts[i] === "development"));
  assert.equal(planSplit(list.map((s) => ({ ...s, synthetic: true }))).possible, false);
});
test("too few independent groups: no split is invented", () => {
  const list = Array.from({ length: 50 }, (_, i) => ({ id: "p" + i, session: "s" + (i % 8), family: "f" + (i % 2) }));
  assert.equal(planSplit(list).possible, false);
});
