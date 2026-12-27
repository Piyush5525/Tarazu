import {
  ScanGate as BaseGate,
  LINE_FORMATS,
  readScan,
} from "../../.reference/shared/core/shop/scan-read.ts";
import { distinctCodes } from "../products/normalize.js";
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
 * V3: one camera frame, one vote. However often a frame is decoded, cropped,
 * turned or retried, it counts once. `frame` is the id from takeNewFrame().
 * A repeated, older or unidentified frame never votes for a code, but a second
 * code found in it still blocks the choice.
 * One gate serves one attempt. Two different product codes anywhere in it, even
 * seconds apart, mean two packets: from then on it never selects one.
 */
export class FrameGate extends ScanGate {
  #frame = -Infinity;
  #reads = [];
  #codes = [];
  /** Two different codes were read in this attempt. */
  several = false;
  willAccept(raw, now, frame) {
    return (
      frame > this.#frame && !this.#several(raw) && super.willAccept(raw, now)
    );
  }
  #several(raw) {
    return this.several || distinctCodes([...this.#codes, ...raw]).length > 1;
  }
  /** vote false: remember what the frame showed, but do not count it. */
  push(raw, now, frame, vote = true) {
    this.several = this.#several(raw);
    // One reading of each code is enough to remember.
    this.#codes = distinctCodes([...this.#codes, ...raw]).map((c) => ({
      text: c.rawBarcode,
      format: c.format,
    }));
    if (this.several) return { read: null, seen: "several" };
    const fresh = Number.isFinite(frame) && frame > this.#frame;
    if (fresh) {
      this.#frame = frame;
      this.#reads = [];
    }
    if (!vote) return { read: null, seen: "steadying" };
    let all = raw;
    if (frame === this.#frame) all = this.#reads = [...this.#reads, ...raw];
    if (!fresh && new BaseGate().push(all, now).seen !== "several")
      return { read: null, seen: "repeat" };
    return super.push(all, now);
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
/**
 * The two ways of reading that can be compared in the lab. A view is the frame
 * turned by some degrees, and with `even` its light evened out (contrast.js).
 * search: one view per frame that gave nothing, in this order.
 * check:  all of these before a code is accepted, to find a second one.
 * confirm: a check view other than the one that found the code must read the
 *          same code, or the frame gets no vote. A blurred or damaged barcode
 *          can give a wrong number with a valid check digit, mostly from one
 *          angle only.
 * All other rules are the same in every mode.
 * guard:  V3.1. Refuse when the frame also shows something that looks like a
 *         second barcode, even if it cannot be read (stripes.js).
 * patient: V3.2. One such picture does not refuse yet, see SecondBarcode.
 * combined: V3.3. Reads like difficult, refuses like patient.
 */
const plain = (degrees) => ({ degrees, even: false }),
  even = (degrees) => ({ degrees, even: true });
const baseline = {
  search: SEARCH_TILTS.map(plain),
  check: CHECK_TILTS.map(plain),
  confirm: false,
};
const difficult = {
  search: [even(0), plain(-30), even(30), plain(-12), even(45), plain(30), even(-30), plain(12), even(-12), plain(45), even(12)],
  check: [even(0), even(-30), even(30), plain(-12), plain(12)],
  confirm: true,
};
export const MODES = {
  baseline,
  guarded: { ...baseline, guard: true },
  patient: { ...baseline, guard: true, patient: true },
  difficult,
  combined: { ...difficult, guard: true, patient: true },
};
/**
 * Decides over the pictures of one attempt what a possible second barcode means.
 * V3.1: the first picture that shows one refuses. V3.2 (patient): print on a can
 * can look like bars for a moment. So the first one only takes away the vote and
 * asks for three clean pictures in a row; the second one refuses.
 */
export class SecondBarcode {
  static CLEAN = 3;
  #patient;
  #clean = 0;
  /** Pictures that showed one. */
  times = 0;
  constructor(patient = false) {
    this.#patient = patient;
  }
  /** A picture in which a code was read. @returns "refuse" | "wait" | "vote" */
  see(another) {
    if (another) {
      this.times++;
      this.#clean = 0;
      return this.#patient && this.times < 2 ? "wait" : "refuse";
    }
    this.#clean++;
    return this.times && this.#clean < SecondBarcode.CLEAN ? "wait" : "vote";
  }
}
export const UPRIGHT = plain(0);
export const otherViews = (views, found) =>
  views.filter((v) => v.degrees !== found.degrees || v.even !== found.even);
/** Did the other views read the same code as this frame's first reading? */
export function confirmed(found, others) {
  const codes = (l) => distinctCodes(l).map((c) => c.key);
  const mine = codes(found);
  return mine.length === 1 && codes(others).includes(mine[0]);
}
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
/** The first step that stopped an attempt without a result, for the export. */
export function failedAt({ digits, decision, frames, stats }) {
  if (digits) return null;
  if (decision === "multiple") return "several codes";
  if (decision === "second barcode") return "a second barcode in view, not read";
  if (!frames) return "camera: no new frame";
  if (stats.candidate) return "agreement: too few frames agreed";
  if (stats["validation rejected"]) return "validation: not a product code";
  // The reader does not say whether it saw bars it could not decode.
  return "reading: no code found or decoded";
}
export function assess(raw) {
  const valid = raw.map(readScan).filter(Boolean);
  if (!raw.length) return "no decode";
  if (!valid.length) return "validation rejected";
  if (new Set(valid.map((v) => v.code)).size > 1) return "multiple";
  return "candidate";
}
