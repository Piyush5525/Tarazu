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
  /** Would push() accept a code from this frame? Changes nothing. */
  willAccept(raw, now) {
    if (now - this.#severalAt < SEVERAL_HOLD_MS) return false;
    return !!Object.assign(new BaseGate(), this).push(raw, now).read;
  }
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
/**
 * The reader misses sharp barcodes that are slanted. When a frame gives nothing
 * it is read once more turned by one of these angles, a different one each time.
 * The reader also tries quarter turns itself, so these cover the full circle.
 */
export const SEARCH_TILTS = [-30, 30, -12, 45, 12];
/** Before a code is accepted, the frame is reread to find a second one. */
export const CHECK_TILTS = [-12, 12, -30, 30];
export const options = {
  formats: [...LINE_FORMATS],
  tryHarder: true,
  tryRotate: true,
  maxNumberOfSymbols: 4,
  // Cut-off or crumpled barcodes can be read as invented numbers with a valid
  // check digit. In tests on phone photos those had at most 4 agreeing lines.
  minLineCount: 6,
};
/** A tilted reread only looks for a second code, so weaker evidence counts. */
export const tiltOptions = { ...options, minLineCount: 2 };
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
