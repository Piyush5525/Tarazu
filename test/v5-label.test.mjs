// Typed text only. This says nothing about reading a label with a camera.
import test from "node:test";
import assert from "node:assert/strict";
import { parseLabel, readDates } from "../backend/labels/parse.js";
import { matchBatch, review } from "../frontend/label-text/review.js";
const f = (text, field) => parseLabel(text).fields[field];
const mrp = (text) => { const x = f(text, "mrpPaise"); return x.state === "read" ? x.value : [x.state, ...x.options]; };

test("MRP: near numbers stay apart, in paise", () => {
  for (const [t, p] of [["MRP ₹10", 1000], ["MRP ₹100", 10000], ["MRP ₹15", 1500], ["MRP ₹50", 5000], ["MRP ₹500", 50000], ["MRP Rs. 10.00", 1000], ["M.R.P. ₹ 1,249.50 (incl. of all taxes)", 124950], ["Maximum Retail Price Rs 99/-", 9900], ["MRP ₹5.5", 550], ["MRP: 20/-", 2000]])
    assert.equal(mrp(t), p, t);
  assert.deepEqual(f("MRP ₹100", "mrpPaise").why, ["CHECK_DECIMAL_POINT"]); // 1.00 or 100?
  assert.deepEqual(f("MRP ₹100.00", "mrpPaise").why, []);
});
test("MRP: Hindi and mixed labels", () => {
  assert.equal(mrp("अधिकतम खुदरा मूल्य ₹ ४५.००"), 4500);
  assert.equal(mrp("एम.आर.पी. रु. 20.00 सभी कर सहित"), 2000);
  assert.equal(mrp("MRP / अधिकतम खुदरा मूल्य: ₹10.00"), 1000);
});
test("MRP: nothing else on the pack is taken for it", () => {
  for (const t of ["Customer care 1800 425 444 444", "USP ₹0.13 per g", "Net Wt 80 g", "Batch No 500", "FSSAI 10012031000312", "20% OFF", "Save ₹5"])
    assert.deepEqual(mrp(t), ["missing"], t);
  const all = "MRP ₹10.00 USP ₹0.13/g Batch B500 Save ₹2";
  assert.equal(mrp(all), 1000);
  assert.equal(f(all, "unitPrice").value, 13);
  assert.equal(f(all, "lot").value, "B500");
  assert.equal(mrp("MRP ₹10.00 (₹0.13 per g)"), 1000);
});
test("MRP: uncertain means a person decides", () => {
  assert.deepEqual(mrp("MRP ₹50 MRP ₹60"), ["conflict", 5000, 6000]);
  assert.deepEqual(mrp("MRP 710.00"), ["unsure", 71000]); // ₹10.00 read as 710.00?
  assert.deepEqual(mrp("MRP ₹1O.00"), ["unsure"]); // letter O: no digit is guessed
  assert.deepEqual(mrp("₹20.00"), ["unsure", 2000]); // a price, but is it the MRP?
  assert.deepEqual(mrp("MRP\n₹20.00"), ["unsure", 2000]);
  assert.deepEqual(mrp("MRP ₹0.00"), ["unsure"]);
  assert.deepEqual(f("MRP: see bottom of pack", "mrpPaise").why, ["PRINTED_ELSEWHERE_ON_PACK"]);
});
test("dates: month stays month, unclear stays unclear, impossible is refused", () => {
  const d = (t) => readDates(t).map((x) => x.meanings.map((m) => m.date));
  assert.deepEqual(d("JAN 2026"), [["2026-01"]]);
  assert.deepEqual(d("07/26"), [["2026-07"]]);
  assert.deepEqual(d("07/2026"), [["2026-07"]]);
  assert.deepEqual(d("25/12/26"), [["2026-12-25"]]);
  assert.deepEqual(d("12 JAN 26"), [["2026-01-12"]]);
  assert.deepEqual(d("2026-02-28"), [["2026-02-28"]]);
  assert.deepEqual(d("05/06/26"), [["2026-06-05", "2026-05-06"]]);
  assert.deepEqual(d("05/05/26"), [["2026-05-05"]]);
  assert.deepEqual(d("31/02/26"), [[]]);
  assert.deepEqual(d("05/06"), [[]]);
  assert.deepEqual(d("२५/१२/२६"), [["2026-12-25"]]);
});
test("made, packed, best before and expiry are kept apart", () => {
  const l = parseLabel("MFD 12 JAN 2026 PKD 14 JAN 2026\nBEST BEFORE JUL 2026 EXP 15/08/2026 B.NO. TM24A").fields;
  assert.equal(l.manufactured.value.date, "2026-01-12");
  assert.equal(l.packedOn.value.date, "2026-01-14");
  assert.deepEqual(l.bestBefore.value, { date: "2026-07", precision: "month" });
  assert.equal(l.expiry.value.date, "2026-08-15");
  assert.equal(l.lot.value, "TM24A");
});
test("a shelf life is not a date and no date is worked out", () => {
  const l = parseLabel("Best before 6 months from packaging. PKD 03/26").fields;
  assert.deepEqual(l.shelfLife.value, { count: 6, unit: "months", from: "packedOn" });
  assert.equal(l.bestBefore.state, "missing");
  assert.equal(l.expiry.state, "missing");
  assert.equal(l.packedOn.value.date, "2026-03");
  assert.deepEqual(f("USE WITHIN 30 DAYS", "shelfLife").why, ["START_NOT_PRINTED"]);
  assert.deepEqual(f("निर्माण से 9 महीने", "shelfLife").value.count, 9);
});
test("unclear dates: two headings, no heading, wrong order", () => {
  assert.deepEqual(f("MFD/PKD: 01/26", "manufactured").why, ["TWO_HEADINGS"]);
  assert.equal(f("MFD/PKD: 01/26", "manufactured").state, "unsure");
  const loose = parseLabel("25/12/2026\nNet Wt 80 g");
  assert.equal(loose.fields.expiry.state, "missing");
  assert.deepEqual(loose.warnings, ["DATES_WITHOUT_HEADING"]);
  const wrong = parseLabel("MFD 01/2027 EXP 06/2026");
  assert.equal(wrong.fields.expiry.state, "conflict");
  assert.equal(wrong.fields.manufactured.value, null);
  assert.equal(f("EXP 05/06/26", "expiry").options.length, 2);
  assert.equal(f("EXP 07/26 EXP 08/26", "expiry").state, "conflict");
});
test("lot: a date or a price is not a lot", () => {
  assert.equal(f("Lot No: 24-A/113", "lot").value, "24-A/113");
  assert.equal(f("Batch No. 25/12/26", "lot").state, "unsure");
  assert.equal(f("Batch No: see crimp", "lot").state, "missing");
});
test("pack size, multipacks and extra", () => {
  assert.deepEqual(f("Net Qty: 80 g", "packSize").value, { packs: 1, size: 80, unit: "g" });
  assert.deepEqual(f("NET WT 4 x 50 g", "packSize").value, { packs: 4, size: 50, unit: "g" });
  assert.deepEqual(f("शुद्ध मात्रा ८० ग्राम", "packSize").value, { packs: 1, size: 80, unit: "g" });
  assert.equal(f("Net Wt 80 g + 20 g extra", "packSize").state, "unsure");
  assert.equal(f("Energy per 100 g", "packSize").state, "missing");
});
test("faint text is never taken as read, and the text is kept", () => {
  const l = parseLabel([{ text: "MRP ₹50.00", confidence: 0.4 }]);
  assert.equal(l.fields.mrpPaise.value, null);
  assert.deepEqual(l.fields.mrpPaise.options, [5000]);
  assert.equal(l.text, "MRP ₹50.00");
});
test("cost, selling price and quantity are never proposed", () => {
  const l = parseLabel("MRP ₹50.00 Net Qty 80 g 12 units");
  assert.equal(l.purchaseCostPaise, null);
  assert.equal(l.sellingPricePaise, null);
  assert.equal(l.quantity, null);
  assert.equal(l.fields.name.state, "missing");
  assert.equal(l.requiresReview, true);
});
test("random text: never crashes, never an impossible date or price", () => {
  let s = 5;
  const r = (n) => (s = (s * 48271) % 2147483647) % n;
  const bits = ["MRP", "₹", "Rs.", "EXP", "MFD", "PKD", "12", "05/06/26", "31/02/2026", "JAN", "2026", "Batch", "USP", "/g", "\n", ".", ":", "O", "समाप्ति", "५०", "Best before", "6 months", "%", "1800 425"];
  for (let i = 0; i < 20000; i++) {
    const l = parseLabel(Array.from({ length: 1 + r(9) }, () => bits[r(bits.length)]).join(r(2) ? " " : ""));
    for (const x of Object.values(l.fields)) assert.ok(x.state === "read" ? x.value !== null : x.value === null);
    const p = l.fields.mrpPaise.value;
    assert.ok(p === null || (Number.isSafeInteger(p) && p > 0));
    for (const k of ["expiry", "manufactured"]) { const d = l.fields[k].value; assert.ok(!d || !Number.isNaN(Date.parse(d.date))); }
  }
});
test("review: every shown field needs a decision, and nothing is saved", () => {
  const d = parseLabel("MRP ₹10.00 EXP 05/06/26 B.No T1");
  assert.deepEqual(review(d, {}, { quantity: 5 }).fields, ["mrpPaise", "expiry", "lot"]);
  const ok = { mrpPaise: { accept: true }, lot: { accept: true } };
  assert.equal(review(d, { ...ok, expiry: { accept: true } }, { quantity: 5 }).code, "CHOOSE_A_VALUE");
  assert.equal(review(d, { ...ok, expiry: { unknown: true } }, { quantity: 0 }).code, "QUANTITY_NEEDED");
  const r = review(d, { ...ok, expiry: { value: d.fields.expiry.options[0] } }, { quantity: 5 }).stockIn;
  assert.equal(r.mrpPaise, 1000);
  assert.equal(r.expiry.date, "2026-06-05");
  assert.equal(r.purchaseCostPaise, null);
  assert.equal(r.saved, false);
  assert.equal(r.basis.expiry, "entered by a person");
});
test("one barcode, several batches: a different MRP or date is a new batch", () => {
  const e = (date) => ({ date, precision: "month" }), old = { batchId: "b1", lot: "T1", mrpPaise: 1000, expiry: e("2026-06") };
  assert.equal(matchBatch([], old).result, "new");
  assert.deepEqual(matchBatch([old], { ...old }), { result: "existing", batchId: "b1" });
  assert.equal(matchBatch([old], { ...old, mrpPaise: 1200 }).result, "new");
  assert.equal(matchBatch([old], { ...old, expiry: e("2026-09") }).result, "new");
  assert.equal(matchBatch([old], { mrpPaise: 1000 }).result, "ask");
  assert.equal(matchBatch([old, { ...old, batchId: "b2", lot: "T2" }], { mrpPaise: 1000 }).batchIds.length, 2);
  assert.deepEqual(old, { batchId: "b1", lot: "T1", mrpPaise: 1000, expiry: e("2026-06") });
});
test("a batch number read by a camera is always compared by a person", () => {
  // Windows' text reader gave 8342 for a printed B342. Nothing in it can tell.
  const l = parseLabel("Batch No. 8342", { camera: true }).fields.lot;
  assert.equal(l.state, "unsure");
  assert.deepEqual(l.options, ["8342"]);
  assert.deepEqual(l.why, ["COMPARE_LETTERS_AND_DIGITS"]);
  assert.equal(f("Batch No. 8342", "lot").state, "read");
});
