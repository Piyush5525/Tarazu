import test from "node:test";
import assert from "node:assert/strict";
import { FrameGate, ScanGate } from "../.lab/core.mjs";
import { takeNewFrame } from "../.lab/frame.mjs";
const a = { text: "8909081007224", format: "EAN13" },
  b = { text: "8901491981682", format: "EAN13" },
  ean8 = { text: "90162602", format: "EAN8" };

test("the fault: the V2 gate accepts one frame decoded twice, V3 does not", () => {
  const old = new ScanGate();
  old.push([a], 0);
  assert.equal(old.push([a], 17).read.code, a.text); // same picture, counted twice
  const gate = new FrameGate();
  gate.push([a], 0, 1000);
  for (let t = 17; t < 2000; t += 17) {
    assert.equal(gate.willAccept([a], t, 1000), false);
    assert.deepEqual(gate.push([a], t, 1000), { read: null, seen: "repeat" });
  }
});
test("two separate frames of a packet that does not move still count", () => {
  const gate = new FrameGate();
  gate.push([a], 0, 1000);
  assert.equal(gate.willAccept([a], 67, 67667), true);
  assert.equal(gate.push([a], 67, 67667).read.code, a.text);
});
test("a short code needs three frames, however often two are repeated", () => {
  const gate = new FrameGate();
  for (const frame of [1, 1, 1, 2, 2, 2, 2]) assert.equal(gate.push([ean8], frame, frame).read, null);
  assert.equal(gate.push([ean8], 3, 3).read.code, ean8.text);
});
test("a retry of the same frame adds no vote, but a second code in it blocks", () => {
  const gate = new FrameGate();
  gate.push([a], 0, 1);
  assert.equal(gate.push([a, a], 10, 1).read, null); // cropped or turned copy
  assert.equal(gate.push([b], 20, 1).seen, "several");
  assert.equal(gate.push([a], 40, 2).seen, "several");
  assert.equal(gate.push([a], 80, 3).read, null);
});
test("older and unidentified frames never vote", () => {
  const gate = new FrameGate();
  gate.push([a], 0, 10);
  for (const frame of [9, undefined, null, NaN, Infinity, -Infinity])
    assert.equal(gate.push([a], 20, frame).read, null, String(frame));
  assert.equal(gate.push([a, b], 30, undefined).seen, "several");
  assert.equal(new FrameGate().push([a], 0).read, null);
});
test("one accepted packet held in view is still counted once", () => {
  const gate = new FrameGate();
  let count = 0;
  for (let i = 0; i < 60; i++) if (gate.push([a], i * 67, i).read) count++;
  assert.equal(count, 1);
});
test("a frame is drawn only when new, and never with an uncertain origin", () => {
  let draws = 0;
  const take = (ids, last) => takeNewFrame({}, last, () => draws++, { idOf: () => ids.shift() });
  assert.equal(take([5], 5), null);
  assert.equal(take([4], 5), null);
  assert.equal(draws, 0);
  assert.equal(take([6, 6], 5), 6);
  assert.equal(draws, 1);
  // The camera moved on while drawing: draw again and use the newer id.
  assert.equal(take([6, 7, 7], 5), 7);
  assert.equal(draws, 3);
  // It keeps moving: skip rather than guess.
  assert.equal(take([6, 7, 8, 9], 5), null);
});
