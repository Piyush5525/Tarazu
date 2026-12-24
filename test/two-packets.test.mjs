import test from "node:test";
import assert from "node:assert/strict";
import { ScanGate, SEVERAL_HOLD_MS } from "../.lab/core.mjs";
const a = { text: "8909081007224", format: "EAN13" },
  b = { text: "8901491981682", format: "EAN13" };
// Frame patterns seen on a phone: both codes, then one drops out briefly.
for (const [both, blank, single] of [
  [20, 0, 3],
  [1, 0, 2],
  [19, 5, 2],
  [12, 0, 2],
])
  test(`second packet is remembered: ${both} both, ${blank} blank, ${single} single`, () => {
    const g = new ScanGate();
    let t = 0;
    const push = (reads) => g.push(reads, (t += 38));
    for (let i = 0; i < both; i++) assert.equal(push([a, b]).seen, "several");
    for (let i = 0; i < blank; i++) assert.equal(push([]).read, null);
    for (let i = 0; i < single; i++) {
      const out = push([a]);
      assert.equal(out.read, null);
      assert.equal(out.seen, "several");
    }
  });
test("remaining packet is selected once the hold has passed", () => {
  const g = new ScanGate();
  g.push([a, b], 0);
  assert.equal(g.push([a], SEVERAL_HOLD_MS - 1).read, null);
  assert.equal(g.push([a], SEVERAL_HOLD_MS).read, null);
  assert.equal(g.push([a], SEVERAL_HOLD_MS + 40).read.code, a.text);
});
test("accepted packet is not counted again after a second one passes by", () => {
  const g = new ScanGate();
  g.push([a], 0);
  assert.equal(g.push([a], 40).read.code, a.text);
  g.push([a, b], 80);
  for (let t = 120; t < 4000; t += 40) assert.equal(g.push([a], t).read, null);
});
