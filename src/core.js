import {
  ScanGate as BaseGate,
  LINE_FORMATS,
  readScan,
} from "../.reference/shared/core/shop/scan-read.ts";
export { readScan };
/** After two codes shared a frame, how long none may be selected. */
export const SEVERAL_HOLD_MS = 1000;
/**
 * The pinned gate forgets a second packet as soon as one frame misses it, so
 * two blurred frames were enough to select the other one. Remember it instead.
 */
export class ScanGate extends BaseGate {
  #severalAt = -Infinity;
  push(raw, now) {
    // A throwaway gate classifies this frame alone, without casting a vote.
    const { seen } = new BaseGate().push(raw, now);
    if (seen === "several") this.#severalAt = now;
    if (now - this.#severalAt >= SEVERAL_HOLD_MS) return super.push(raw, now);
    if (seen === "nothing") return { read: null, seen };
    this.hold(now); // drop votes; an already accepted packet is still in view
    return { read: null, seen: "several" };
  }
}
export const options = {
  formats: [...LINE_FORMATS],
  tryHarder: true,
  tryRotate: true,
  maxNumberOfSymbols: 4,
};
export function compare(expected, read) {
  if (!read) return "no-read";
  if (expected === "NONE") return "unexpected";
  if (!expected) return "unscored";
  if (!read.gtin14) return "review";
  return read.gtin14 === expected.padStart(14, "0") ? "match" : "wrong-digits";
}
export function assess(raw) {
  const valid = raw.map(readScan).filter(Boolean);
  if (!raw.length) return "no decode";
  if (!valid.length) return "validation rejected";
  if (new Set(valid.map((v) => v.code)).size > 1) return "multiple";
  return "candidate";
}
