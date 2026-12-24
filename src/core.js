import {
  ScanGate,
  LINE_FORMATS,
  readScan,
} from "../.reference/shared/core/shop/scan-read.ts";
export { ScanGate, readScan };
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
