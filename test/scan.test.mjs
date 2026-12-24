import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { createRequire } from "node:module";
import { ScanGate, readScan, options, compare, assess } from "../.lab/core.mjs";
const a = { text: "4006381333931", format: "EAN13" },
  b = { text: "5901234123457", format: "EAN13" };
test("valid GTIN remains a string", () =>
  assert.equal(readScan(a).gtin14, "04006381333931"));
test("wrong check digit rejected", () =>
  assert.equal(readScan({ ...a, text: "4006381333932" }), null));
test("partial read rejected", () =>
  assert.equal(readScan({ ...a, text: "400638" }), null));
test("different codes block selection", () =>
  assert.equal(new ScanGate().push([a, b], 0).seen, "several"));
test("two copies in one frame are one vote", () =>
  assert.equal(new ScanGate().push([a, a], 0).read, null));
test("separate good frames agree", () => {
  const g = new ScanGate();
  g.push([a], 0);
  assert.equal(g.push([a], 50).read.code, a.text);
});
test("packet held continuously does not count twice", () => {
  const g = new ScanGate();
  let count = 0;
  for (let i = 0; i < 60; i++) if (g.push([a], i * 100).read) count++;
  assert.equal(count, 1);
});
test("intentional rescan after removal", () => {
  const g = new ScanGate();
  g.push([a], 0);
  g.push([a], 100);
  g.push([], 1600);
  g.push([a], 1700);
  assert.equal(g.push([a], 1800).read.code, a.text);
});
test("blank camera frame differs from validator rejection", () => {
  assert.equal(assess([]), "no decode");
  assert.equal(assess([{ ...a, text: "1" }]), "validation rejected");
});
test("equivalent UPC and EAN compare equally", () =>
  assert.equal(
    compare(
      "036000291452",
      readScan({ format: "EAN13", text: "0036000291452" }),
    ),
    "match",
  ));
test("wrong, unscored, negative and timeout are distinct", () => {
  assert.equal(compare(b.text, readScan(a)), "wrong-digits");
  assert.equal(compare("", readScan(a)), "unscored");
  assert.equal(compare("NONE", readScan(a)), "unexpected");
  assert.equal(compare(a.text, null), "no-read");
});
test("synthetic PNG decoded with the real local WASM reader", async () => {
  const wasmBinary = readFileSync(
    createRequire(import.meta.url).resolve(
      "zxing-wasm/reader/zxing_reader.wasm",
    ),
  );
  await prepareZXingModule({
    overrides: { wasmBinary },
    fireImmediately: true,
  });
  const r = await readBarcodes(readFileSync(".lab/sample.png"), options);
  assert.equal(r.length, 1);
  assert.equal(r[0].text, a.text);
  assert.equal(r[0].isValid, true);
});
