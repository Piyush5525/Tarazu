// V3.3 joins two tested parts and adds no rule of its own.
import assert from "node:assert/strict";
import test from "node:test";
import { MODES } from "../.lab/core.mjs";

test("V3.3 reads like V3 test and refuses like V3.2", () => {
  const { guard, patient, ...reading } = MODES.combined;
  assert.deepEqual(reading, MODES.difficult);
  assert.equal(guard, MODES.patient.guard);
  assert.equal(patient, MODES.patient.patient);
});
test("the earlier ways of reading keep their rules", () => {
  assert.ok(!MODES.baseline.guard && !MODES.baseline.confirm);
  assert.ok(!MODES.difficult.guard && !MODES.difficult.patient);
  assert.ok(!MODES.guarded.patient && !MODES.guarded.confirm && !MODES.patient.confirm);
});
