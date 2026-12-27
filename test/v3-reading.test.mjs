import test from "node:test";
import assert from "node:assert/strict";
import { FrameGate, MODES, confirmed, failedAt, otherViews, options, tiltOptions } from "../.lab/core.mjs";
import { frameClock, takeNewFrame } from "../.lab/frame.mjs";
import { evenLight } from "../.lab/contrast.mjs";
import { cameraFacts, cameraTools, keepFocusing, setLight } from "../.lab/camera.mjs";

const a = { text: "8909081007224", format: "EAN13" },
  b = { text: "8901491981682", format: "EAN13" },
  short = { text: "90162602", format: "EAN8" };

test("two codes anywhere in one attempt: never select one again", () => {
  const gate = new FrameGate();
  gate.push([a], 0, 1);
  assert.equal(gate.push([b], 100, 2).seen, "several");
  // Long after both were seen, and with only one of them in view.
  for (let i = 3; i < 40; i++) {
    assert.equal(gate.willAccept([a], i * 100, i), false);
    assert.equal(gate.push([a], i * 100, i).read, null);
  }
  assert.equal(gate.several, true);
});
test("one code in several spellings is not two packets", () => {
  const gate = new FrameGate();
  gate.push([{ text: "036000291452", format: "UPCA" }], 0, 1);
  const { read } = gate.push([{ text: "0036000291452", format: "EAN13" }], 50, 2);
  assert.equal(read.gtin14, "00036000291452");
  assert.equal(gate.several, false);
});
test("wrong check digits and unreadable numbers are not a second packet", () => {
  const gate = new FrameGate();
  gate.push([a, { text: "8909081007225", format: "EAN13" }], 0, 1);
  assert.equal(gate.push([a], 50, 2).read.code, a.text);
});
test("a second code found only in the final check still stops the choice", () => {
  const gate = new FrameGate();
  gate.push([a], 0, 1);
  assert.equal(gate.willAccept([a], 50, 2), true);
  assert.equal(gate.push([a, b], 50, 2).read, null);
  assert.equal(gate.push([a], 100, 3).read, null);
});
test("both ways of reading accept by the same rules and look for a second code", () => {
  for (const mode of Object.values(MODES)) {
    assert.ok(mode.check.length >= 4);
    assert.ok(mode.search.length >= 5);
  }
  assert.equal(options.minLineCount, 6);
  assert.equal(tiltOptions.minLineCount, 2);
  const gate = new FrameGate();
  gate.push([short], 0, 1);
  assert.equal(gate.push([short], 50, 2).read, null); // short codes need three
  assert.equal(gate.push([short], 99, 3).read.code, short.text);
});

/** A picture of bars, brightness 200 and 40, with light falling on it. */
function bars(w, h, light) {
  const d = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      d.fill(((x >> 2) & 1 ? 200 : 40) * light(x, y), (y * w + x) * 4, (y * w + x) * 4 + 3);
  return d;
}
test("even light: bars in deep shadow come out like bars in the light", () => {
  const w = 163, h = 90; // not a multiple of the 8-pixel squares
  const out = evenLight(bars(w, h, (x) => 1 - (0.85 * x) / w), w, h);
  assert.equal(out.length, w * h * 4);
  for (const x0 of [16, 80, 144]) {
    const at = (x) => out[(45 * w + x) * 4];
    assert.ok(at(x0 + 6) - at(x0 + 2) > 60, "clear bars at " + x0);
  }
  assert.equal(out[3], 255);
});
test("even light: an empty area stays empty", () => {
  const out = evenLight(new Uint8ClampedArray(100 * 60 * 4).fill(130), 100, 60);
  assert.ok(out.every((v, i) => i % 4 === 3 || v === 128));
});
test("even light changes nothing in the picture it was given", () => {
  const d = bars(64, 64, () => 1), copy = d.slice();
  evenLight(d, 64, 64);
  assert.deepEqual(d, copy);
});

test("without frame timestamps, one shown frame is skipped between two votes", () => {
  const had = globalThis.VideoFrame;
  delete globalThis.VideoFrame;
  try {
    assert.equal(frameClock({}), null); // cannot tell at all: the lab refuses
    let tell, cancelled;
    const video = {
      requestVideoFrameCallback: (f) => ((tell = f), 9),
      cancelVideoFrameCallback: (h) => (cancelled = h),
    };
    const clock = frameClock(video);
    assert.equal(takeNewFrame(video, -Infinity, () => {}, clock), null);
    tell(0, { presentedFrames: 4 });
    assert.equal(takeNewFrame(video, -Infinity, () => {}, clock), 4);
    tell(0, { presentedFrames: 5 }); // may still be the picture of 4
    assert.equal(takeNewFrame(video, 4, () => {}, clock), null);
    tell(0, { presentedFrames: 6 });
    assert.equal(takeNewFrame(video, 4, () => {}, clock), 6);
    clock.close();
    assert.equal(cancelled, 9);
  } finally {
    if (had) globalThis.VideoFrame = had;
  }
});
test("camera extras are used only where the camera reports them", async () => {
  const asked = [];
  const track = (can, now = {}, refuse = false) => ({
    label: "rear",
    getCapabilities: () => can,
    getSettings: () => now,
    applyConstraints: async (c) => {
      if (refuse) throw Error("OverconstrainedError");
      asked.push(c.advanced[0]);
    },
  });
  assert.deepEqual(cameraTools({}), { light: false, zoom: false, focus: false });
  assert.equal(await keepFocusing(track({})), false);
  const phone = { torch: true, zoom: { min: 1, max: 8 }, focusMode: ["continuous", "manual"] };
  assert.deepEqual(cameraTools(track(phone)), { light: true, zoom: true, focus: true });
  assert.equal(await keepFocusing(track(phone, { focusMode: "continuous" })), false);
  assert.deepEqual(asked, []);
  assert.equal(await keepFocusing(track(phone, { focusMode: "manual" })), true);
  assert.deepEqual(asked, [{ focusMode: "continuous" }]);
  assert.equal(await setLight(track(phone, {}, true), true), false);
  assert.deepEqual(cameraFacts(track({}, { width: 1280, deviceId: "x" })), { width: 1280, name: "rear" });
});
test("the export says where an attempt stopped", () => {
  const f = (o) => failedAt({ digits: null, decision: "none", frames: 9, stats: {}, ...o });
  assert.equal(f({ digits: a.text }), null);
  assert.match(f({ frames: 0 }), /camera/);
  assert.match(f({ stats: { "no decode": 9 } }), /reading/);
  assert.match(f({ stats: { "validation rejected": 1 } }), /validation/);
  assert.match(f({ stats: { candidate: 1, "no decode": 8 } }), /agreement/);
  assert.match(f({ decision: "multiple" }), /several/);
});
test("difficult packets: a number seen from one angle only gets no vote", () => {
  const views = MODES.difficult.check;
  assert.equal(MODES.difficult.confirm, true);
  assert.equal(confirmed([a], [], []), false);
  assert.equal(confirmed([a], [b]), false);
  assert.equal(confirmed([a], [{ text: a.text + " ", format: "EAN-13" }]), true);
  // The view that found it cannot confirm itself.
  assert.equal(otherViews(views, views[1]).length, views.length - 1);
  assert.equal(otherViews(views, { degrees: 0, even: false }).length, views.length);
  const gate = new FrameGate();
  gate.push([a], 0, 1);
  assert.equal(gate.push([a], 50, 2, false).read, null);
  assert.equal(gate.push([a], 60, 2).read, null); // the frame is used up
  assert.equal(gate.push([a], 100, 3).read.code, a.text);
});
test("a second code still counts in a frame that got no vote", () => {
  const gate = new FrameGate();
  gate.push([a], 0, 1);
  gate.push([a, b], 50, 2, false);
  assert.equal(gate.several, true);
});
