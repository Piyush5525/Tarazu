// V5.7 rules with made-up reader output. The reader itself is not run here:
// this says nothing about how well a real pack is read.
import assert from "node:assert/strict";
import test from "node:test";
import { dates, headings, priceWithoutSign, sortLines, suggest, withoutName, withoutTime } from "../backend/labels/code.js";
import { alphabet, boxes, blur, erase, gapBefore, letters, readText, sidewaysPrint, toGray, turnPicture, versions } from "../backend/labels/read.js";

const at = (texts) => texts.map((text, i) => ({ x: 0, y: i * 50, w: 100, h: 40, text }));
const read = (texts) => { const r = sortLines(at(texts)); return { ...Object.fromEntries(Object.entries(r.fields).map(([k, l]) => [k, l.map((o) => o.value)])), loose: r.loose.map((o) => o.value) }; };
const lines = (...versions) => versions[0].map((_, i) => ({ x: 0, y: i * 50, w: 100, h: 40, readings: versions.map((v) => ({ text: v[i], score: 0.95 })) }));
const HEAD = ["NS/BN/", "₹ PER g:", "MFD.", "/USE BY:", "NET WT.:"];

test("two dates under MFD./USE BY: follow the order of the headings", () => {
  const r = read(["NS/BN/", "3.1/A0421B7^^/0.45", "PERg:", "10N0V26/09MAR27", "MFD.", "48g", "/USE BY:", "NET WT.:"]);
  assert.deepEqual([r.made, r.expiry, r.batch, r.bestBefore, r.loose], [["2026-11-10"], ["2027-03-09"], ["A0421B7^^"], [], []]);
});
test("two dates without headings are not told apart", () => {
  const r = read(["10NOV26/09MAR27"]);
  assert.deepEqual([r.made, r.expiry, r.loose], [[], [], ["2026-11-10", "2027-03-09"]]);
});
test("only one date where two are expected: no guess which one it is", () => {
  const r = read([...HEAD, "10NOV26/C9MAR27"]);
  assert.deepEqual([r.made, r.expiry, r.loose], [[], [], ["2026-11-10"]]);
});
test("letters right before a date, and headings in the same line", () => {
  const can = read(["PR10FEB26/12:30", "E09MAR28/6500"]);
  assert.deepEqual([can.made, can.expiry], [["2026-02-10"], ["2028-03-09"]]);
  const row = read(["MFD: 12/11/2026 EXP: 25/12/2027", "B.NO. TM24A"]);
  assert.deepEqual([row.expiry, row.batch], [["2027-12-25"], ["TM24A"]]);
  assert.deepEqual(row.made, ["2026-11-12", "2026-12-11"]); // day and month could be swapped
});
test("best before and expiry stay apart; a time span is not a date", () => {
  const r = read(["PKD 10 NOV 26", "BEST BEFORE 09 MAR 27"]);
  assert.deepEqual([r.made, r.bestBefore, r.expiry], [["2026-11-10"], ["2027-03-09"], []]);
  const span = read(["PKD 10 NOV 26", "BEST BEFORE 6 MONTHS FROM PACKAGING"]);
  assert.equal(span.bestBefore.length, 1);
  assert.ok(!/^\d{4}-/.test(span.bestBefore[0]));
  assert.deepEqual(span.expiry, []);
});
test("only O and 0 are treated as alike; other damage is not repaired", () => {
  assert.equal(dates("1ON0V26").dates[0].date, "2026-11-10");
  for (const t of ["10NOV2C", "4MAR27", "31FEB26", "45NOV26", "10NQV26", "10NOV267"]) assert.deepEqual(dates(t).dates, [], t);
});
test("price per gram and net weight are not the MRP", () => {
  assert.deepEqual(read([...HEAD, "3.1/A0421B7^^/0.45", "48g"]).mrp, []);
  assert.deepEqual(read(["MRP ₹20.00 incl. of all taxes"]).mrp, [2000]);
});
test("a slash in the wrong number of parts gives no batch number", () => {
  assert.deepEqual(read(["NS/BN/", "PER g:", "A0421B7/0.45"]).batch, []);
});
test("versions that differ are all shown, the most frequent first", () => {
  const s = suggest(lines(["MFD: 10NOV26"], ["MFD: 10NOV20"], ["MFD: 10NOV20"]), { today: new Date("2026-12-27") });
  assert.deepEqual(s.fields.made.map((o) => [o.value, o.votes]), [["2020-11-10", 2], ["2026-11-10", 1]]);
  assert.deepEqual(s.warnings.map((w) => w.code), ["YEAR_LOOKS_WRONG"]);
  assert.equal(s.saved, false);
  assert.equal(suggest(lines(["MFD 10NOV26 EXP 09MAR25"]), { today: new Date("2026-12-27") }).warnings[0].code, "BEFORE_IT_WAS_MADE");
  assert.deepEqual(suggest([]).fields.made, []);
});
test("headings keep their printed order", () => {
  assert.deepEqual(headings("#NS/BN/").found.map((f) => f.field), ["serves", "batch"]);
  assert.deepEqual(headings("MFD./USE BY:").found.map((f) => f.field), ["made", "expiry"]);
});
test("reading model output: repeats count once, other scripts are left out", () => {
  const table = alphabet(["A", "中", "B"]), step = (i, p = 0.9) => Array.from({ length: 5 }, (_, k) => (k === i ? p : 0.01));
  const r = letters([step(1), step(1), step(0), step(1), step(3), step(2)].flat(), 6, 5, table);
  assert.equal(r.text, "AAB");
  assert.ok(!table.allowed.includes(2));
});
test("finding text: one slanted line is one box, a speck is none", () => {
  const w = 200, h = 80, map = new Float32Array(w * h);
  for (let x = 30; x < 170; x++) for (let y = 0; y < 8; y++) map[(30 + y + Math.round(x * 0.1)) * w + x] = 0.9;
  map[5 * w + 5] = 0.9;
  const b = boxes(map, w, h);
  assert.equal(b.length, 1);
  assert.ok(Math.abs(b[0].turn - Math.atan(0.1)) < 0.02 && b[0].w > 140 && b[0].h > 8);
});
test("pale print beside black print becomes dark in the second version", () => {
  const w = 400, h = 200, rgba = new Uint8ClampedArray(w * h * 4).fill(180);
  const bar = (x0, v) => { for (let y = 60; y < 140; y++) for (let x = x0; x < x0 + 100; x++) if (x % 12 < 5) rgba.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3); };
  bar(20, 20); bar(280, 165);
  const v = versions(toGray(rgba, w, h, w)), least = (p) => Math.min(...Array.from({ length: 80 }, (_, i) => p.data[100 * w + 290 + i]));
  assert.ok(least(v[0]) > 160);
  assert.ok(least(v[1]) < 120, String(least(v[1])));
});
/** [text, x, y]: headings on the left, values on the right and higher up. */
const place = (list) => { const r = sortLines(list.map(([text, x, y]) => ({ x, y, w: text.length * 18, h: 40, text }))); return { ...Object.fromEntries(Object.entries(r.fields).map(([k, l]) => [k, l.map((o) => o.value)])), loose: r.loose.map((o) => o.value) }; };
const COLUMN = [["NET QUANTITY :", 0, 0], ["200 g", 500, 5], ["15/11/26", 500, 90], ["MFG. DATE :", 0, 100], ["13/04/27", 500, 130], ["XYZ15A", 500, 170], ["USE BY", 0, 180], ["Rs. 65.00", 500, 210], ["Rs.0.32 Per g", 500, 250], ["BATCH NO. :", 0, 260], ["MRP. ₹(INCL. OF", 0, 340], ["ALL TAXES);USP:", 0, 420]];
test("columns at different heights: matched only when kinds and order agree", () => {
  const r = place(COLUMN);
  assert.deepEqual([r.made, r.expiry, r.batch, r.mrp, r.bestBefore, r.loose], [["2026-11-15"], ["2027-04-13"], ["XYZ15A"], [6500], [], []]);
});
test("columns with any one line missing or one more: no date and no batch is assigned", () => {
  for (const gone of COLUMN.filter(([t]) => !/NET|200/.test(t))) {
    const r = place(COLUMN.filter((l) => l !== gone));
    assert.deepEqual([r.made, r.expiry], [[], []], gone[0]);
  }
  const more = place([...COLUMN, ["07/12/26", 500, 290]]);
  assert.deepEqual([more.made, more.expiry], [[], []]);
});
test("turning a picture: four quarter turns give the same picture", () => {
  const p = { data: Uint8Array.from([1, 2, 3, 4, 5, 6]), w: 3, h: 2 }, once = turnPicture(p, 1);
  assert.deepEqual([[...once.data], once.w, once.h], [[4, 1, 5, 2, 6, 3], 2, 3]);
  assert.deepEqual(turnPicture(turnPicture(p, 1), 3), p);
  assert.deepEqual(turnPicture(turnPicture(p, 2), 2), p);
  assert.deepEqual([...turnPicture({ data: Uint8Array.from([1, 1, 2, 2]), w: 2, h: 1 }, 2, 2).data], [2, 2, 1, 1]);
});
test("sideways print is erased, and a line ends in the gap before it", () => {
  const w = 400, h = 200, data = new Float32Array(w * h).fill(200), ink = (x0, x1, y0, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data[y * w + x] = 20; };
  ink(100, 280, 90, 110); ink(290, 310, 40, 160);
  const strip = { x: 300, y: 100, w: 36, h: 140, turn: 0 }, line = { x: 200, y: 100, w: 230, h: 36, turn: 0 }, clean = erase({ data, w, h }, [strip]).data;
  assert.equal(clean[100 * w + 300], 200);
  assert.equal(clean[100 * w + 200], 20);
  const x = gapBefore({ data, w, h }, line, strip);
  assert.ok(x > 280 && x <= 290, String(x));
  ink(280, 290, 98, 102);
  assert.equal(gapBefore({ data, w, h }, line, strip), null);
});
test("a code that sideways print touches is withheld, dates are not", () => {
  const list = COLUMN.map(([text, x, y]) => ({ x, y, w: text.length * 18, h: 40, mixed: x > 0, readings: [{ text, score: 0.95 }] })), s = suggest(list, { today: new Date("2026-12-27") });
  assert.deepEqual([s.fields.batch, s.fields.made[0].value, s.fields.expiry[0].value], [[], "2026-11-15", "2027-04-13"]);
  assert.ok(s.warnings.some((w) => w.code === "SIDEWAYS_PRINT_TOUCHES"));
});
test("a weight read as 2009, and ALLTAXES without a space, do not stop the match", () => {
  const r = place(COLUMN.map(([t, ...p]) => [t.replace("200 g", "2009").replace("ALL TAXES", "ALLTAXES"), ...p]));
  assert.deepEqual([r.made, r.expiry, r.batch], [["2026-11-15"], ["2027-04-13"], ["XYZ15A"]]);
});
test("a character that could be another one is pointed out", () => {
  const s = suggest([{ x: 0, y: 0, w: 9, h: 9, readings: [{ text: "BATCH NO. D0215K6", score: 0.9, alike: [..."BATCH NO. D"].map(() => "").concat("Q", "", "", "", "", "") }] }]);
  assert.deepEqual(s.warnings.map((w) => w.value), ["Character 2 (0) could also be Q"]);
});
test("a short sideways piece counts only in line with a long one", () => {
  const long = { x: 1202, y: 124, w: 84, h: 186, text: "06:30" }, near = { x: 1184, y: 238, w: 82, h: 84, text: "30" }, apart = { ...near, x: 700 }, far = { ...near, y: 600 };
  assert.deepEqual(sidewaysPrint([long, near, apart, far]), [long, near]);
  assert.deepEqual(sidewaysPrint([near]), []);
});
test("USE BY and PKD ON right before a date name it", () => {
  assert.deepEqual(read(["USE BY 25/07/27"]).expiry, ["2027-07-25"]);
  assert.deepEqual(read(["PKD ON 16/10/26"]).made, ["2026-10-16"]);
  assert.deepEqual(read(["MF0 16/10/26 13:45"]).made, ["2026-10-16"]);
});
test("a time after a code is cut only at a visible space", () => {
  const gaps = (text, wide) => [...text].map((_, i) => (wide.includes(i) ? 2 : 1));
  assert.equal(withoutTime("X4401126021:30", gaps("X4401126021:30", [8, 9])), "X4401126");
  assert.equal(withoutTime("X440112621:30", gaps("X440112621:30", [8])), "X4401126");
  assert.equal(withoutTime("X4401126021:30", gaps("X4401126021:30", [])), "X4401126021:30");
  assert.equal(withoutTime("X4401126021:30", gaps("X4401126021:30", [9])), "X4401126021:30"); // the 0 may belong to the code
  const l = (text, y, wide = []) => ({ x: 0, y, w: 100, h: 40, text, gaps: gaps(text, wide) }), at = [l("NO. OF SERVES", 0), l("PER PACK/ B. NO.:", 50)];
  assert.deepEqual(sortLines([...at, l("2.2/X4401126021:30", 60, [12, 13])]).fields.batch.map((o) => o.value), ["X4401126"]);
  assert.deepEqual(sortLines([...at, l("2.2/X4401126021:30", 60)]).fields.batch, []);
});
test("without a rupee sign a price needs a space before it and a clear end", () => {
  const p = (t) => priceWithoutSign(t)?.paise ?? null;
  assert.deepEqual(["MRP 3 70/-", "MRF 70.-", "MRP 20.00 incl. of all taxes"].map(p), [7000, 7000, 2000]);
  for (const t of ["MRF370.-", "MRPE 702-", "MRP3 701-", "MRP 702-", "MRP ₹70/-", "MRP"]) assert.equal(p(t), null, t);
  const s = (...v) => suggest(lines(...v.map((t) => [t])));
  assert.deepEqual(s("MRP 370/-", "MRP 3 70/-", "MRP 3 70/-").fields.mrp, []); // readings differ
  const one = s("MRP 3 70/-", "MRF 70.-", "MRF370.-");
  assert.deepEqual([one.fields.mrp[0].value, one.warnings[0].code], [7000, "NO_RUPEE_SIGN"]);
});
test("a single letter before a code belongs to it", () => {
  assert.deepEqual(read(["BN K 7467A16"]).batch, ["K 7467A16"]);
});
test("a heading joined with the dates of the next column still counts", () => {
  const l = (text, y) => ({ x: 0, y, w: 100, h: 40, text }), r = sortLines([l("NO. OF SERVES", 0), l("2.2/X4401126", 10), l("PER PACK/ B. NO.: 10/11/26 & 09/04/27", 50), l("MFD & USE BY:", 90)]).fields;
  assert.deepEqual([r.batch, r.made, r.expiry].map((f) => f[0]?.value), ["X4401126", "2026-11-10", "2027-04-09"]);
});
test("the quick blur gives what a slow, plain one gives", () => {
  const w = 23, h = 17, data = Float32Array.from({ length: w * h }, (_, i) => (i * 7919) % 256), r = 3; // sigma 3 is three boxes of 7
  let slow = Float64Array.from(data);
  for (let i = 0; i < 3; i++) for (const [dx, dy] of [[1, 0], [0, 1]]) slow = slow.map((_, p) => { let s = 0; for (let k = -r; k <= r; k++) s += slow[Math.min(h - 1, Math.max(0, ((p / w) | 0) + k * dy)) * w + Math.min(w - 1, Math.max(0, (p % w) + k * dx))]; return s / 7; });
  const quick = blur({ data, w, h }, 3).data;
  assert.ok(slow.every((v, i) => Math.abs(v - quick[i]) < 0.001));
});
test("no model is asked the same thing twice", async () => {
  const w = 640, h = 400, rgba = new Uint8ClampedArray(w * h * 4).map((_, i) => (((i >> 2) % w >> 4) + ((i >> 2) / w >> 5)) % 3 ? 220 : 30), asked = new Set();
  let twice = 0, reads = 0;
  const seen = (d, dims) => { let n = 0; for (let i = 0; i < d.length; i++) n = (Math.imul(n, 31) + (d[i] * 1e6 | 0)) | 0; const k = dims.join() + n; if (asked.has(k)) twice++; asked.add(k); };
  const find = async (d, dims) => { seen(d, dims); const [, , H, W] = dims, map = new Float32Array(W * H); for (const top of [100, 300, 500]) for (let y = top; y < top + 30; y++) map.fill(0.9, y * W + 100, y * W + 500); return { data: map, dims }; };
  const read = async (d, dims) => { reads++; seen(d, dims); const data = new Float32Array(40 * 4); for (let s = 0; s < 40; s++) data[s * 4 + (s % 2 ? 1 + (s >> 1) % 2 : 0)] = 0.9; return { data, dims: [1, 40, 4] }; };
  const r = await readText(rgba, w, h, { find, read }, alphabet(["A", "7"]));
  assert.ok(r.lines.length === 3 && r.lines.every((l) => l.readings.length === 3) && reads > 9);
  assert.equal(twice, 0);
});
test("prices and codes without a heading are listed, never put in a field", () => {
  const can = suggest(lines(...Array(3).fill(["PR14MAY26/21:07/95.00", "EX14MAY28/7316/0.40/ml"])));
  assert.deepEqual([can.fields.mrp, can.fields.batch], [[], []]);
  assert.deepEqual(can.unnamed.map((o) => [o.kind, o.value, o.votes, o.for]), [["price", 9500, 3, ["mrp"]], ["code", "7316", 3, ["batch", "mrp"]]]);
  const one = (t) => withoutName(t).map((o) => o.value);
  assert.deepEqual(one("BH U 5128B09K31"), ["U 5128B09K31"]); // the heading is misread, the person corrects it
  assert.deepEqual(one("MRFE 40/-X"), [4000]);
  for (const t of ["USE BY 12/07127", "Rs.0.41 Per g", "NET WT.: 250 g", "120 KCAL", "13:45", "1800112233", "FOR DETAILS", "0.50"]) assert.deepEqual(one(t), [], t);
});
test("the list is only for empty fields and for what two readings agree on", () => {
  const named = suggest(lines(...Array(3).fill(["MRP Rs. 85.00", "BATCH NO. XK24A", "95.00", "7316"])));
  assert.deepEqual([named.fields.mrp[0].value, named.fields.batch[0].value, named.unnamed], [8500, "XK24A", []]);
  assert.deepEqual(suggest(lines(["7316"], ["7318"], ["7376"])).unnamed, []);
});
const inColumns = (...edits) => { const all = edits.map((edit) => edit(COLUMN.filter(([t]) => !/USP/.test(t)))); return all[0].map(([, x, y], i) => ({ x, y, w: all[0][i][0].length * 18, h: 40, readings: all.map((l) => ({ text: l[i][0], score: 0.95 })) })); };
const same = (l) => l, extraDigit = (l) => l.map(([t, ...at]) => [t === "13/04/27" ? "13/04/276" : t, ...at]);
test("the heading of the price per gram may be missing only where the frame ends", () => {
  const cut = suggest(inColumns(same, same, same), { height: 380 }).fields;
  assert.deepEqual([cut.made[0].value, cut.expiry[0].value, cut.batch[0].value], ["2026-11-15", "2027-04-13", "XYZ15A"]);
  // Room for one more line below: something was overlooked.
  for (const height of [500, undefined]) { const f = suggest(inColumns(same, same, same), { height }).fields; assert.deepEqual([f.made, f.expiry, f.batch], [[], [], []]); }
});
test("a date with a digit too many keeps its place but gives no value", () => {
  const one = suggest(inColumns(extraDigit, same, extraDigit), { height: 380 });
  assert.deepEqual([one.fields.made[0].votes, one.fields.batch[0].votes, one.fields.expiry.map((o) => [o.value, o.votes])], [3, 3, [["2027-04-13", 1]]]);
  assert.deepEqual(one.warnings.filter((w) => w.field === "expiry").map((w) => w.code), ["DATE_NOT_CLEAN"]);
  const all = suggest(inColumns(extraDigit, extraDigit, extraDigit), { height: 380 });
  assert.deepEqual([all.fields.expiry, all.fields.batch[0].value, all.unnamed.filter((o) => o.for.includes("batch"))], [[], "XYZ15A", []]);
});
test("a rupee sign read as a digit: both prices are listed, with a mark; prices per ml are not", () => {
  const s = suggest(lines(["PR14MAY26/21:07/395.00", "EX14MAY28/7316/30.40/m"], ["PR14MAY26/21:07/395.00", "EX14MAY28/7316/10.40/ml"], ["PR14MAY26/21:07/95.00", "EX14MAY28/7316/10.40/m"]));
  assert.deepEqual([s.fields.mrp, s.unnamed.map((o) => [o.value, o.votes, o.unsigned ?? false])], [[], [["7316", 3, false], [39500, 2, true], [9500, 1, true]]]);
  assert.deepEqual(withoutName("14MAY26/₹95.00").map((o) => o.unsigned ?? false), [false]);
  assert.deepEqual(withoutName("13/04/276"), []);
});
