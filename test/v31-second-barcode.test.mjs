// A second barcode that cannot be read must still stop the choice.
import assert from "node:assert/strict";
import test from "node:test";
import { MODES, SecondBarcode, failedAt } from "../.lab/core.mjs";
import { otherStripes, stripes, upright } from "../.lab/stripes.mjs";

const W = 1280, H = 720;
function picture(draw) {
  const data = new Uint8ClampedArray(W * H * 4).fill(150);
  draw((x, y, v) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = ((y | 0) * W + (x | 0)) * 4; data[i] = data[i + 1] = data[i + 2] = v; });
  return { data, width: W, height: H };
}
/** A barcode-like label: 95 modules, middle cx,cy, turned. `soft`: less contrast, as in a bad picture. */
const label = (cx, cy, turn = 0, { bar = 3, dark = 30, light = 235, seed = 7 } = {}) => (dot) => {
  let s = seed; const m = Array.from({ length: 95 }, (_, i) => (i % 2 && i % 5 ? 1 : (s = (s * 48271) % 2147483647) % 2)), c = Math.cos(turn), d = Math.sin(turn), w = (95 * bar) / 2 + 20;
  for (let b = -80; b <= 80; b += 0.6) for (let a = -w; a <= w; a += 0.6) { const k = Math.floor((a + (95 * bar) / 2) / bar); dot(cx + a * c - b * d, cy + a * d + b * c, m[k] ? dark : light); }
};
const both = (...l) => picture((dot) => l.forEach((f) => f(dot)));

test("one barcode, upright or turned: nothing else is seen", () => {
  for (const turn of [0, 0.4, 1.2, Math.PI / 2, -0.7]) { const found = stripes(both(label(640, 360, turn))); assert.equal(found.length, 1, String(turn)); assert.equal(otherStripes(found, { x: 640, y: 360 }).length, 0); }
});
test("a second barcode is seen, also when it is pale, turned or partly out of view", () => {
  for (const second of [label(960, 360), label(960, 380, 1.1), label(960, 360, 0, { dark: 120, light: 175 }), label(1230, 360, 0.2)]) {
    const others = otherStripes(stripes(both(label(330, 360), second)), { x: 330, y: 360 }); assert.equal(others.length, 1); assert.ok(others[0].x > 800);
  }
});
test("an empty picture, one edge and small print are not barcodes", () => {
  assert.equal(stripes(picture(() => {})).length, 0);
  assert.equal(stripes(picture((dot) => { for (let y = 0; y < H; y++) for (let x = 600; x < W; x++) dot(x, y, 20); })).length, 0);
  let s = 5; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  assert.equal(stripes(picture((dot) => { for (let y = 60; y < 660; y += 22) for (let x = 100; x < 1180; x += 12) for (let k = 0; k < 40; k++) dot(x + r() * 9, y + r() * 14, 20); })).length, 0);
});
test("of the places around the code only the smallest is the code itself", () => {
  const code = { x: 200, y: 400, angle: 0, across: 280, along: 100, changes: 50 }, big = { x: 400, y: 500, angle: 0, across: 700, along: 600, changes: 70 };
  assert.deepEqual(otherStripes([big, code], { x: 205, y: 398 }), [big]); assert.deepEqual(otherStripes([big], { x: 205, y: 398 }), []);
});
test("a place found in a turned view is brought back to the upright picture", () => {
  const p = { x: 900, y: 200 }, r = Math.PI / 6, a = p.x - W / 2, b = p.y - H / 2, turned = { x: a * Math.cos(r) - b * Math.sin(r) + W / 2, y: a * Math.sin(r) + b * Math.cos(r) + H / 2 }, back = upright(turned, 30, W, H);
  assert.ok(Math.abs(back.x - 900) < 1e-9 && Math.abs(back.y - 200) < 1e-9);
});
test("only the V3.1 way has the new rule; it reads exactly like Baseline", () => {
  const { guard, ...rest } = MODES.guarded; assert.equal(guard, true); assert.deepEqual(rest, MODES.baseline); assert.ok(!MODES.baseline.guard && !MODES.difficult.guard);
  assert.equal(failedAt({ digits: null, decision: "second barcode", frames: 2, stats: { candidate: 2 } }), "a second barcode in view, not read");
});
test("V3.1 refuses at once; V3.2 refuses at the second sight", () => {
  const run = (patient, seen) => { const w = new SecondBarcode(patient); return [...seen].map((c) => w.see(c === "x")).join(" "); };
  assert.equal(run(false, ".x"), "vote refuse"); assert.equal(run(true, "xx"), "wait refuse"); assert.equal(run(true, ".x.x"), "vote wait wait refuse");
  assert.equal(run(true, "x...."), "wait wait wait vote vote"); assert.equal(run(true, "x..x"), "wait wait wait refuse"); assert.equal(run(true, "..."), "vote vote vote");
  const { patient, ...rest } = MODES.patient; assert.equal(patient, true); assert.deepEqual(rest, MODES.guarded);
});
