// The real scanner gate, session and hand-off format, with a PRACTICE ledger in
// place of the app. The real app, its screens and its sync are not tested here.
import test from "node:test";
import assert from "node:assert/strict";
import { FrameGate } from "../.lab/core.mjs";
import { MemoryStore, ScanSession, validateCandidate } from "../.lab/v2.mjs";
import { PracticeLedger } from "../backend/handoff/practice-ledger.js";

const CHIPS = { text: "8909081007224", format: "EAN13" },
  CAN = { text: "90162602", format: "EAN8" };
const noList = { state: "unavailable", get: () => null };
let n = 0;
const newId = () => "id-" + ++n;

async function shop(shopId = "practice", disk) {
  const store = new MemoryStore();
  for (const [productId, name, packSize] of [["chips", "Practice Chips", 80], ["chips-big", "Practice Chips", 160], ["can", "Practice Can", 250]])
    await store.putProduct({ shopId, productId, name, brand: "Practice", packSize, packUnit: "g", active: true });
  const ledger = new PracticeLedger(shopId, disk);
  const session = new ScanSession({ shopId, store, catalogue: noList, person: "tester", deviceId: "phone-1", mayCorrect: true, newId, now: () => "2026-12-25T00:00:00Z", onWithdraw: (id) => ledger.withdraw(id) });
  return { store, ledger, session };
}
/** One attempt: camera frames through the real gate, then the real lookup. */
async function scan({ session }, frames) {
  const gate = new FrameGate(), id = session.begin(), seen = [];
  let accepted = null;
  frames.forEach((reads, i) => {
    seen.push(...reads);
    const { read } = gate.push(reads, i * 40, i);
    if (read) accepted ??= reads.find((r) => r.text.endsWith(read.code)) ?? reads[0];
  });
  return session.identify(id, { accepted, seen });
}
const held = (code, frames = 40) => Array.from({ length: frames }, () => [code]);
async function link(s, code, productId) {
  const { candidate } = await scan(s, held(code));
  const p = await s.session.proposeLink(candidate, { productId });
  const r = await s.session.confirmLink(p.proposal.proposalId, { checked: p.proposal.checks, typedDigits: code.text });
  assert.equal(r.ok, true);
}
const useOnce = async (s, code) => {
  const { candidate } = await scan(s, held(code));
  const r = await s.session.useOnce(candidate, { checked: candidate.warnings });
  assert.equal(r.ok, true);
  return r.handoff;
};

test("a scan makes one candidate for review and no transaction", async () => {
  const s = await shop();
  await link(s, CHIPS, "chips");
  const r = await scan(s, held(CHIPS, 200)); // held in view for 200 frames
  assert.deepEqual(validateCandidate(r.candidate), []);
  assert.equal(r.candidate.lookupStatus, "LINKED");
  assert.equal(r.candidate.requiresConfirmation, true);
  assert.deepEqual(s.ledger.events, []);
  assert.deepEqual(s.ledger.draft.lines, []);
});
test("practice shop: 50 in, five in the cart, one taken out, four sold, restart", async () => {
  const disk = new Map(), s = await shop("practice", disk);
  await link(s, CHIPS, "chips");
  s.ledger.stockIn({ id: "in-1", productId: "chips", batchId: "b1", quantity: 50, mrpPaise: 1000 });
  s.ledger.stockIn({ id: "in-1", productId: "chips", batchId: "b1", quantity: 50, mrpPaise: 1000 }); // tapped twice
  const taken = [];
  for (let i = 0; i < 5; i++) {
    const h = await useOnce(s, CHIPS);
    s.ledger.take(h, newId);
    s.ledger.take(h, newId); // delivered twice
    taken.push(h.handoffId);
  }
  assert.equal(new Set(taken).size, 5);
  assert.equal(s.ledger.draft.lines.length, 5);
  assert.equal(s.ledger.stock("chips"), 50); // a draft sells nothing
  s.ledger.setQuantity(taken[2], 0);
  const id = s.ledger.draft.id;
  assert.equal(s.ledger.confirm(id).ok, true);
  assert.equal(s.ledger.confirm(id).repeated, true); // double tap
  const after = new PracticeLedger("practice", disk); // restart
  assert.equal(after.confirm(id).repeated, true);
  assert.equal(after.stock("chips"), 46);
  assert.equal(after.sold("chips"), 4);
  assert.equal(after.events.filter((e) => e.type === "SALE").length, 1);
});
test("one more unit is a decision, not a side effect of the camera", async () => {
  const s = await shop();
  await link(s, CHIPS, "chips");
  const h = await useOnce(s, CHIPS);
  s.ledger.take(h, newId);
  s.ledger.setQuantity(h.handoffId, 3);
  assert.equal(s.ledger.draft.lines[0].quantity, 3);
  assert.equal(s.ledger.setQuantity(h.handoffId, 1.5).ok, false);
  s.ledger.take(h, newId); // a late repeat does not reset or add
  assert.equal(s.ledger.draft.lines[0].quantity, 3);
});
test("a removed item does not come back with a late repeat, also after a restart", async () => {
  const disk = new Map(), s = await shop("practice", disk);
  await link(s, CHIPS, "chips");
  const h = await useOnce(s, CHIPS);
  s.ledger.take(h, newId);
  s.ledger.setQuantity(h.handoffId, 0);
  assert.equal(new PracticeLedger("practice", disk).take(h, newId).repeated, true);
  assert.equal(s.ledger.draft.lines.length, 0);
});
test("pressing yes twice gives one hand-off; cancelling gives none", async () => {
  const s = await shop();
  await link(s, CHIPS, "chips");
  const { candidate } = await scan(s, held(CHIPS));
  const use = () => s.session.useOnce(candidate, { checked: candidate.warnings });
  const [a, b] = await Promise.all([use(), use()]);
  assert.equal(a.handoff.handoffId, b.handoff.handoffId);
  s.session.cancel();
  assert.equal((await use()).code, "STALE");
});
test("answers from an older scan or another shop are refused", async () => {
  const s = await shop();
  await link(s, CHIPS, "chips");
  const old = (await scan(s, held(CHIPS))).candidate;
  await scan(s, held(CAN));
  assert.equal((await s.session.useOnce(old)).code, "STALE");
  const h = await useOnce(s, CHIPS);
  s.session.setShop("other");
  assert.equal((await s.session.useOnce(h.candidate)).code, "STALE");
  assert.equal(new PracticeLedger("other").take(h, newId).code, "OTHER_SHOP");
  // The other shop knows nothing about this barcode.
  assert.equal((await scan(s, held(CHIPS))).candidate.lookupStatus, "UNKNOWN");
});
test("two packets in view, or a conflict: nothing can be handed over", async () => {
  const s = await shop();
  await link(s, CHIPS, "chips");
  const two = await scan(s, [[CHIPS], [CAN], ...held(CHIPS)]);
  assert.equal(two.candidate.lookupStatus, "AMBIGUOUS");
  assert.equal((await s.session.useOnce(two.candidate)).code, "NOT_USABLE");
  // Another phone linked the same barcode to the bigger pack at the same time.
  const [mine] = await s.store.eventsFor("practice", "gtin:08909081007224");
  await s.store.append({ ...mine, eventId: "other-phone", productId: "chips-big", deviceId: "phone-2" });
  const c = (await scan(s, held(CHIPS))).candidate;
  assert.equal(c.lookupStatus, "CONFLICT");
  assert.equal(c.productId, null);
  assert.equal((await s.session.useOnce(c)).code, "CHOOSE_A_PRODUCT");
});
test("a corrected link takes the wrong item out of the draft", async () => {
  const s = await shop();
  await link(s, CHIPS, "can"); // wrong on purpose
  const { candidate } = await scan(s, held(CHIPS));
  const h = (await s.session.useOnce(candidate, { checked: candidate.warnings })).handoff;
  s.ledger.take(h, newId);
  await s.session.removeLink(candidate);
  assert.equal(s.ledger.draft.lines.length, 0);
});
test("same barcode, two batches with different MRPs: the person says which", async () => {
  const s = await shop();
  await link(s, CHIPS, "chips");
  s.ledger.stockIn({ id: "a", productId: "chips", batchId: "old", quantity: 10, mrpPaise: 1000 });
  s.ledger.stockIn({ id: "b", productId: "chips", batchId: "new", quantity: 10, mrpPaise: 1200 });
  const h = await useOnce(s, CHIPS);
  assert.equal(h.candidate.mrpPaise, null); // the scanner does not know either
  assert.equal(h.candidate.batchNumber, null);
  assert.equal(s.ledger.take(h, newId).askBatch, true);
  assert.equal(s.ledger.confirm(s.ledger.draft.id).code, "WHICH_BATCH");
  s.ledger.chooseBatch(h.handoffId, "new");
  assert.equal(s.ledger.confirm(s.ledger.draft.id).ok, true);
  assert.deepEqual(s.ledger.batches("chips").map((b) => b.quantity), [10, 9]);
});
test("one sale delivered twice is one; two equal sales are two", async () => {
  const s = await shop();
  await link(s, CHIPS, "chips");
  s.ledger.stockIn({ id: "in", productId: "chips", batchId: "b", quantity: 50 });
  const sales = [];
  for (let i = 0; i < 2; i++) {
    s.ledger.take(await useOnce(s, CHIPS), newId);
    sales.push(s.ledger.confirm(s.ledger.draft.id).sale);
  }
  const strip = ({ id, ...rest }) => rest;
  assert.deepEqual(strip(sales[0]), strip(sales[1])); // alike in everything but the id
  assert.equal(s.ledger.stock("chips"), 48);
  const other = new PracticeLedger("practice"); // a second phone, events late, twice, out of order
  for (const e of [...sales.reverse(), ...s.ledger.events, ...sales]) assert.equal(other.receiveEvent(e).ok, true);
  assert.equal(other.stock("chips"), 48);
  assert.equal(other.receiveEvent({ ...sales[0], lines: [] }).code, "ID_USED_FOR_SOMETHING_ELSE");
});
