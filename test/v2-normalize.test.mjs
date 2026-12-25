import test from "node:test";
import assert from "node:assert/strict";
import { identify, typedMatches, distinctCodes, validKey } from "../.lab/v2.mjs";
import { readScan } from "../.lab/core.mjs";
const id = (text, format) => identify({ text, format });

test("each retail format keeps its raw text, format and leading zeros", () => {
  for (const [text, format, gtin14] of [
    ["90162602", "EAN8", "00000090162602"],
    ["8909081007224", "EAN13", "08909081007224"],
    ["042100005264", "UPCA", "00042100005264"],
    ["04252614", "UPCE", "00042100005264"],
    ["18909081007221", "ITF", "18909081007221"],
  ]) {
    const i = id(text, format);
    assert.equal(i.ok, true, text);
    assert.deepEqual([i.rawBarcode, i.format, i.gtin14, i.key], [text, format, gtin14, "gtin:" + gtin14]);
  }
});
test("UPC-A, its EAN-13 spelling and UPC-E share one key", () => {
  const keys = [["042100005264", "UPCA"], ["0042100005264", "EAN13"], ["04252614", "UPCE"], ["(01)00042100005264", "Code128"]];
  assert.equal(new Set(keys.map((k) => id(...k).key)).size, 1);
});
test("the same 8 digits as EAN-8 and as UPC-E are different products", () => {
  // 04252614 is a valid UPC-E; as EAN-8 its check digit fails, so it is refused.
  assert.equal(id("04252614", "EAN8").ok, false);
  // 01234565 is valid as both.
  assert.notEqual(id("01234565", "EAN8").key, id("01234565", "UPCE").key);
  assert.equal(id("01234565", "UPCE").compareDigits, true);
  assert.equal(id("01234565", "EAN8").compareDigits, false);
});
test("a carton is never the packet inside it", () => {
  const packet = id("8909081007224", "EAN13"), carton = id("18909081007221", "ITF");
  assert.equal(carton.ok, true);
  assert.notEqual(packet.key, carton.key);
});
test("wrong, short, long and foreign input is refused with a reason", () => {
  for (const [text, format, reason] of [
    ["8909081007225", "EAN13", "CHECK_DIGIT_WRONG"],
    ["890908100722", "EAN13", "CHECK_DIGIT_WRONG"],
    ["89090810", "EAN13", "CHECK_DIGIT_WRONG"],
    ["890908", "EAN13", "WRONG_LENGTH"],
    ["00000000", "EAN8", "MALFORMED"],
    ["89o9081007224", "EAN13", "MALFORMED"],
    ["", "EAN13", "MALFORMED"],
    ["https://example.com", "QRCode", "UNSUPPORTED_FORMAT"],
    ["8909081007224", "PDF417", "UNSUPPORTED_FORMAT"],
  ]) {
    const i = id(text, format);
    assert.equal(i.ok, false, text + format);
    assert.equal(i.reason, reason, text + format);
  }
  for (const v of [undefined, null, 8909081007224, {}]) assert.doesNotThrow(() => id(v, "EAN13"));
});
test("shop numbers are separated from public ones in every spelling", () => {
  for (const [text, format] of [["2000000000008", "EAN13"], ["(01)02000000000008", "Code128"], ["20000004", "EAN8"], ["ABC-123", "Code128"], ["1234567890", "Code39"]]) {
    const i = id(text, format);
    assert.equal(i.ok, true, text);
    assert.equal(i.shopNumber, true, text);
  }
  assert.equal(id("8909081007224", "EAN13").shopNumber, false);
  assert.equal(id("90162602", "EAN8").shopNumber, false);
});
test("a label that is a damaged product number is flagged and never shares its key", () => {
  const i = id("8909081007225", "Code128");
  assert.equal(i.suspectLabel, true);
  assert.equal(i.key, "label:8909081007225");
  assert.equal(id("1234567890", "Code128").suspectLabel, false);
  assert.notEqual(id("1234567890", "Code128").key, id("01234567890", "Code128").key);
});
test("typed digits: printed short form or full form, nothing near it", () => {
  for (const [printed, full] of [["04252614", "042100005264"], ["01234531", "012300000451"], ["01234543", "012340000053"], ["01234565", "012345000065"]]) {
    const i = id(printed, "UPCE");
    assert.equal(i.gtin14, full.padStart(14, "0"));
    assert.equal(typedMatches(printed, i), true, printed);
    assert.equal(typedMatches(full, i), true, full);
    assert.equal(typedMatches("8909081007224", i), false);
    assert.equal(typedMatches("", i), false);
  }
  const t = id("8909081007224", "EAN13");
  assert.equal(typedMatches("8 909081 007224", t), true);
  assert.equal(typedMatches("8909081007231", t), false);
  assert.equal(typedMatches("ABC-123", id("ABC-123", "Code128")), true);
});
test("two codes are two; half of a long code beside it is not", () => {
  const a = { text: "8909081007224", format: "EAN13" }, b = { text: "90162602", format: "EAN8" }, half = { text: "01234565", format: "UPCE" };
  assert.equal(distinctCodes([a, a, b]).length, 2);
  assert.equal(distinctCodes([half, a, a]).length, 1);
  assert.equal(distinctCodes([half]).length, 1);
  assert.equal(distinctCodes([{ text: "123", format: "EAN13" }]).length, 0);
});
test("identity agrees with the V1 validator for every code it accepts", () => {
  for (const [text, format] of [["8909081007224", "EAN13"], ["90162602", "EAN8"], ["ABC-123", "Code128"], ["(01)08909081007224", "Code128"]])
    assert.equal(id(text, format).code, readScan({ text, format }).code);
});
test("stored keys are checked", () => {
  for (const k of ["gtin:08909081007224", "label:ABC-123"]) assert.equal(validKey(k), true, k);
  for (const k of ["gtin:08909081007225", "gtin:8909081007224", "label:a b", "", null, "x"]) assert.equal(validKey(k), false, String(k));
});
