import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { trainingZip, maxPhotos, maxBytes } from "../frontend/scanner/training.js";
const png = readFileSync(".lab/sample.png");
const image = new Blob([png], { type: "image/png" });
function sample(attempt, expected, digits, result) {
  return {
    trial: { attempt, scene: "Normal", expected, digits, result, frames: 7 },
    image,
    state: digits ? "candidate" : "no decode",
  };
}

test("training ZIP: one lossless frame per kept trial; labelled misses and incorrect reads stay separate", async () => {
  const batch = [
    sample(1, "036000291452", "0036000291452", "match"),
    sample(3, "8902979051071", null, "no-read"),
    sample(4, "8902979051071", "4006381333931", "wrong-digits"),
    sample(7, null, "4006381333931", "unscored"),
    sample(9, "NONE", null, "no-read"),
  ];
  batch[4].trial.scene = "Two packets";
  const zip = await trainingZip("sample", batch);
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  assert.equal(Object.keys(files).length, 6);
  const { samples, session, purpose } = JSON.parse(
    strFromU8(files["manifest.json"]),
  );
  assert.equal(purpose, "barcode-training-only");
  assert.equal(session, "sample");
  assert.equal(samples.length, 5);
  assert.equal(samples[1].file, "frames/0003.png");
  assert.equal(samples[1].selection, "last-processed");
  assert.equal(samples[0].selection, "accepted");
  assert.equal(samples[2].expected, "8902979051071");
  assert.equal(samples[2].digits, "4006381333931");
  assert.equal(samples[3].labelSource, "unlabelled");
  assert.equal(samples[4].labelSource, "scene-control");
  for (const [i, t] of samples.entries()) {
    assert.equal(t.expected, batch[i].trial.expected);
    assert.equal(t.reviewRequired, true);
    assert.equal(t.frameIndex, 7);
    assert.deepEqual(Buffer.from(files[t.file]), png);
  }
});
test("training ZIP rejects absent, empty, duplicate or mislabeled frames", async () => {
  const s = sample(1, null, null, "no-read");
  for (const entries of [
    [],
    [s, s],
    [{ ...s, image: null }],
    [{ ...s, image: new Blob([], { type: "image/png" }) }],
    [{ ...s, trial: { ...s.trial, frames: 0 } }],
    [{ ...s, image: new Blob(["x"], { type: "text/plain" }) }],
  ]) {
    await assert.rejects(trainingZip("sample", entries));
  }
});
test("training ZIP enforces both batch caps", async () => {
  const s = sample(1, null, null, "no-read");
  await assert.rejects(
    trainingZip("sample", Array(maxPhotos + 1).fill(s)),
    /batch size/,
  );
  await assert.rejects(
    trainingZip("sample", [
      { ...s, image: { type: "image/png", size: maxBytes + 1 } },
    ]),
    /Invalid training frame/,
  );
});
