import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStore, StoreError, mappingView, mappingRecord, receiveEvents, importEvent } from "../.lab/v2.mjs";
import { ScanGate } from "../.lab/core.mjs";
import { shop, TEDHE, RED_BULL, OTHER } from "./v2-helpers.mjs";
const KEY = "gtin:08909081007224";

// The incident: a Tedhe Medhe packet opened Red Bull. One test per suspected cause.
test("incident A, wrong decoding: neither number can become the other", async () => {
  const s = await shop();
  await s.link(await s.scan(RED_BULL), "red-bull");
  // Every one-digit misread of the packet fails its check digit.
  for (let i = 0; i < 13; i++)
    for (let d = 0; d < 10; d++) {
      const text = TEDHE.text.slice(0, i) + d + TEDHE.text.slice(i + 1);
      if (text !== TEDHE.text) assert.equal((await s.scan({ ...TEDHE, text })).lookupStatus, "INVALID", text);
    }
  assert.equal((await s.scan(TEDHE)).lookupStatus, "UNKNOWN");
});
test("incident B and J, a wrong tap: warned, separate from using, and correctable", async () => {
  const s = await shop();
  const c = await s.scan(TEDHE);
  // Using the wrong item once saves no link.
  const once = await s.session.useOnce(c, { productId: "red-bull" });
  assert.equal(once.handoff.basis, "PERSON_SELECTED");
  assert.equal((await s.scan(TEDHE)).lookupStatus, "UNKNOWN");
  // Saving needs a second step in which each risk is ticked.
  const again = await s.scan(TEDHE);
  await s.link(await s.scan(RED_BULL), "red-bull");
  assert.equal((await s.session.proposeLink(again, { productId: "red-bull" })).code, "STALE");
  const p = await s.session.proposeLink(await s.scan(TEDHE), { productId: "red-bull" });
  assert.deepEqual(p.proposal.checks, ["NOT_IN_CATALOGUE", "ITEM_HAS_ANOTHER_BARCODE"]);
  assert.deepEqual(p.proposal.otherBarcodes, ["00000090162602"]);
  assert.equal((await s.session.confirmLink(p.proposal.proposalId)).code, "CHECK_FIRST");
  assert.equal((await s.scan(TEDHE)).lookupStatus, "UNKNOWN");
  // If the person insists, the scan opens Red Bull: the incident itself...
  await s.link(await s.scan(TEDHE), "red-bull");
  const wrong = await s.scan(TEDHE);
  assert.equal(wrong.productId, "red-bull");
  // ...and "Wrong item?" fixes it, takes back the item, and keeps the history.
  const used = await s.session.useOnce(wrong);
  const off = await s.session.removeLink(wrong);
  assert.equal(off.candidate.lookupStatus, "UNKNOWN");
  assert.deepEqual(s.withdrawn, [used.handoff.handoffId]);
  assert.equal((await s.link(off.candidate, "tedhe")).candidate.productId, "tedhe");
  assert.deepEqual((await s.store.eventsFor("shop-1", KEY)).map((e) => e.type), ["LINK", "UNLINK", "LINK"]);
  assert.equal((await s.scan(RED_BULL)).productId, "red-bull");
});
test("incident C, wrong public suggestion: it is never a product and never saved", async () => {
  const { list } = await import("./v2-helpers.mjs");
  const s = await shop({ catalogue: await list([["08909081007224", "Red Bull", "Red Bull", "", "", "", "", "", ""]]) });
  const c = await s.scan(TEDHE);
  assert.deepEqual([c.lookupStatus, c.productId], ["SUGGESTED", null]);
  assert.equal((await s.session.useOnce(c)).code, "CHOOSE_A_PRODUCT");
  const p = await s.session.proposeLink(c, { productId: "tedhe" });
  assert.ok(p.proposal.checks.includes("CATALOGUE_NAME_DIFFERS"));
  assert.equal((await s.store.eventsFor("shop-1", KEY)).length, 0);
});
test("incident E, equivalent spellings: no spelling can hide another's link", async () => {
  const s = await shop();
  const upc = { text: "042100005264", format: "UPCA" }, ean = { text: "0042100005264", format: "EAN13" };
  await s.link(await s.scan(upc), "tedhe");
  const c = await s.scan(ean);
  assert.equal(c.productId, "tedhe");
  const p = await s.session.proposeLink(c, { productId: "red-bull" });
  assert.ok(p.proposal.checks.includes("REPLACES_A_LINK"));
  assert.deepEqual(p.proposal.replaces, ["Tedhe Medhe"]);
});
test("incident F, an old result: a late lookup cannot replace a newer scan", async () => {
  const slow = new MemoryStore();
  const real = slow.eventsFor.bind(slow);
  let release, hold = true;
  slow.eventsFor = async (...a) => { if (hold) { hold = false; await new Promise((r) => (release = r)); } return real(...a); };
  const s = await shop({ store: slow });
  const first = s.session.begin();
  const late = s.session.identify(first, { accepted: RED_BULL, seen: [RED_BULL] });
  const now = await s.scan(TEDHE);
  release();
  assert.equal((await late).code, "STALE");
  assert.equal((await s.session.useOnce({ attemptId: first, revision: 1 }, { productId: "red-bull" })).code, "STALE");
  assert.equal((await s.session.useOnce(now, { productId: "tedhe" })).ok, true);
});
test("incident G, two phones: both links stay visible in any order of arrival", async () => {
  const a = await shop({ tag: "a" }), b = await shop({ tag: "b" });
  await a.link(await a.scan(TEDHE), "tedhe");
  await b.link(await b.scan(TEDHE), "red-bull");
  const ea = await a.store.eventsFor("shop-1", KEY), eb = await b.store.eventsFor("shop-1", KEY);
  await receiveEvents(a.store, "shop-1", eb);
  await receiveEvents(b.store, "shop-1", ea);
  for (const s of [a, b]) {
    const c = await s.scan(TEDHE);
    assert.deepEqual([c.lookupStatus, c.productId], ["CONFLICT", null]);
    assert.deepEqual(c.options.map((o) => o.productId).sort(), ["red-bull", "tedhe"]);
    assert.equal((await s.session.useOnce(c)).code, "CHOOSE_A_PRODUCT");
  }
  // One person settles it; the other phone follows once it hears of it.
  assert.equal((await a.link(await a.scan(TEDHE), "tedhe")).ok, true);
  const all = await a.store.eventsFor("shop-1", KEY);
  await receiveEvents(b.store, "shop-1", [...all].reverse());
  assert.equal((await b.scan(TEDHE)).productId, "tedhe");
  assert.deepEqual(await receiveEvents(b.store, "shop-1", all), { added: 0, duplicate: 3, rejected: [] });
});
test("incident H, wrong spreadsheet row: shows a conflict, replaces nothing", async () => {
  const s = await shop();
  await s.link(await s.scan(TEDHE), "tedhe");
  const { event } = importEvent({ shopId: "shop-1", raw: TEDHE, product: { productId: "red-bull", name: "Red Bull" }, eventId: "row-7", createdAt: "2026-12-25" });
  await receiveEvents(s.store, "shop-1", [event]);
  assert.equal((await s.scan(TEDHE)).lookupStatus, "CONFLICT");
});
test("incident I, two packets: no product, no use, no link", async () => {
  const s = await shop();
  await s.link(await s.scan(RED_BULL), "red-bull");
  // V1 accepted Red Bull, but another code was seen in the same attempt.
  const c = await s.scan(RED_BULL, [TEDHE, RED_BULL, RED_BULL]);
  assert.deepEqual([c.lookupStatus, c.productId, c.rawBarcode], ["AMBIGUOUS", null, null]);
  assert.equal((await s.session.useOnce(c, { productId: "red-bull" })).code, "NOT_USABLE");
  assert.equal((await s.session.proposeLink(c, { productId: "red-bull" })).code, "NOT_USABLE");
});

test("two packets, only one readable: looking and using write nothing", async () => {
  const s = await shop();
  await s.link(await s.scan(TEDHE), "tedhe");
  // From here every write is recorded.
  const writes = [];
  for (const name of ["append", "putProduct"]) {
    const real = s.store[name].bind(s.store);
    s.store[name] = (...a) => { writes.push(name); return real(...a); };
  }
  // The second packet was never decoded, so one product is shown for review.
  const c = await s.scan(TEDHE);
  assert.deepEqual([c.lookupStatus, c.productId, c.requiresConfirmation], ["LINKED", "tedhe", true]);
  assert.equal((await s.session.useOnce(c)).ok, true);
  // The same with a barcode that has no link yet.
  const n = await s.scan(RED_BULL);
  assert.equal((await s.session.useOnce(n, { productId: "red-bull" })).ok, true);
  const p = await s.session.proposeLink(n, { productId: "tedhe" });
  assert.ok(p.proposal.checks.length > 0);
  assert.equal((await s.session.confirmLink(undefined, { checked: p.proposal.checks })).code, "STALE");
  assert.equal((await s.session.confirmLink("guess", { checked: p.proposal.checks })).code, "STALE");
  assert.equal((await s.session.confirmLink(p.proposal.proposalId)).code, "CHECK_FIRST");
  assert.deepEqual(writes, []);
  // Only the person's separate, complete confirmation writes, and once.
  assert.equal((await s.session.confirmLink(p.proposal.proposalId, { checked: p.proposal.checks })).ok, true);
  assert.deepEqual(writes, ["append"]);
});
test("nothing accepted by V1 is never looked up", async () => {
  const s = await shop();
  await s.link(await s.scan(RED_BULL), "red-bull");
  for (const seen of [[], [RED_BULL]])
    assert.equal((await s.session.identify(s.session.begin(), { accepted: null, seen })).code, "NO_BARCODE_ACCEPTED");
  const bad = await s.session.identify(s.session.begin(), { accepted: null, seen: [{ text: "8909081007225", format: "EAN13" }] });
  assert.equal(bad.candidate.lookupStatus, "INVALID");
});
test("hand-over from the real V1 gate", async () => {
  const s = await shop(), gate = new ScanGate(), seen = [];
  let read = null;
  for (let t = 0; t < 300 && !read; t += 50) { seen.push(TEDHE); read = gate.push([TEDHE], t).read; }
  const c = await s.scan(seen.find((r) => r.text === read.code), seen);
  assert.equal(c.normalizedGTIN, read.gtin14);
});
test("cancel, new scan, other shop, other choice: earlier questions are dead", async () => {
  for (const change of [
    (s) => s.session.cancel(),
    (s) => s.session.begin(),
    (s) => s.session.setShop("shop-2"),
    (s, c) => s.session.proposeLink(c, { productId: "tedhe" }),
  ]) {
    const s = await shop();
    const c = await s.scan(TEDHE);
    const p = await s.session.proposeLink(c, { productId: "red-bull" });
    await change(s, c);
    assert.equal((await s.session.confirmLink(p.proposal.proposalId, { checked: p.proposal.checks })).code, "STALE");
    assert.equal((await s.store.eventsFor("shop-1", KEY)).length, 0);
  }
});
test("double taps: one link, one hand-over; two real scans stay two", async () => {
  const s = await shop();
  const c = await s.scan(TEDHE);
  const p = (await s.session.proposeLink(c, { productId: "tedhe" })).proposal;
  const both = await Promise.all([1, 2].map(() => s.session.confirmLink(p.proposalId, { checked: p.checks })));
  assert.ok(both[0].ok && both[1].ok);
  assert.equal((await s.store.eventsFor("shop-1", KEY)).length, 1);
  const one = await s.scan(TEDHE);
  const used = await Promise.all([1, 2, 3].map(() => s.session.useOnce(one)));
  assert.equal(new Set(used.map((u) => u.handoff.handoffId)).size, 1);
  assert.equal((await s.session.useOnce(one, { productId: "red-bull" })).code, "ALREADY_USED");
  const next = await s.session.useOnce(await s.scan(TEDHE));
  assert.notEqual(next.handoff.handoffId, used[0].handoff.handoffId);
});
test("using an item and then saving its link hands it over once", async () => {
  const s = await shop();
  const c = await s.scan(TEDHE);
  const a = await s.session.useOnce(c, { productId: "tedhe" });
  const saved = await s.link(c, "tedhe");
  assert.deepEqual(s.withdrawn, []);
  const b = await s.session.useOnce(saved.candidate);
  assert.equal(b.handoff.handoffId, a.handoff.handoffId);
});
test("a removed link is not brought back by the list, a late phone, or by itself", async () => {
  const s = await shop();
  await s.link(await s.scan(RED_BULL), "red-bull");
  const before = await s.store.eventsFor("shop-1", "gtin:00000090162602");
  await s.session.removeLink(await s.scan(RED_BULL));
  await receiveEvents(s.store, "shop-1", before);
  const c = await s.scan(RED_BULL);
  assert.deepEqual([c.lookupStatus, c.productId], ["SUGGESTED", null]);
  assert.ok(c.warnings.includes("LINK_WAS_REMOVED"));
  // Another phone confirms it again without knowing of the removal: ask.
  await receiveEvents(s.store, "shop-1", [{ ...before[0], eventId: "late", parents: [before[0].eventId] }]);
  assert.equal((await s.scan(RED_BULL)).lookupStatus, "CONFLICT");
});
test("deleted or inactive items are not opened or linked", async () => {
  const s = await shop();
  await s.link(await s.scan(TEDHE), "tedhe");
  const shown = await s.scan(TEDHE);
  await s.store.putProduct({ shopId: "shop-1", productId: "tedhe", name: "Tedhe Medhe", active: false });
  assert.equal((await s.session.useOnce(shown)).code, "ITEM_NOT_AVAILABLE");
  const c = await s.scan(TEDHE);
  assert.deepEqual([c.lookupStatus, c.productId], ["UNKNOWN", null]);
  assert.ok(c.warnings.includes("ITEM_NOT_AVAILABLE"));
  assert.equal((await s.session.proposeLink(c, { productId: "tedhe" })).code, "ITEM_NOT_AVAILABLE");
  assert.equal((await s.session.proposeLink(c, { productId: "nobody" })).code, "ITEM_NOT_AVAILABLE");
});
test("shops never see each other's links", async () => {
  const store = new MemoryStore();
  const a = await shop({ store }), b = await shop({ store, shopId: "shop-2" });
  await a.link(await a.scan(TEDHE), "tedhe");
  assert.equal((await b.scan(TEDHE)).lookupStatus, "UNKNOWN");
  const events = await store.eventsFor("shop-1", KEY);
  assert.deepEqual((await receiveEvents(store, "shop-2", events)).rejected.map((r) => r.code), ["OTHER_SHOP"]);
});
test("a link changed elsewhere after it was shown is not used or overwritten", async () => {
  const store = new MemoryStore();
  const a = await shop({ store, tag: "a" }), b = await shop({ store, tag: "b" });
  const ca = await a.scan(TEDHE), p = (await a.session.proposeLink(ca, { productId: "tedhe" })).proposal;
  await b.link(await b.scan(TEDHE), "red-bull");
  assert.equal((await a.session.confirmLink(p.proposalId, { checked: p.checks })).code, "MAPPING_CHANGED");
  assert.equal((await a.session.useOnce(ca, { productId: "tedhe" })).code, "MAPPING_CHANGED");
  assert.equal((await a.scan(TEDHE)).productId, "red-bull");
});
test("a helper may link a new code but not replace or remove one", async () => {
  const store = new MemoryStore();
  const owner = await shop({ store, tag: "o" }), helper = await shop({ store, tag: "h", mayCorrect: false });
  assert.equal((await helper.link(await helper.scan(TEDHE), "tedhe")).ok, true);
  const c = await helper.scan(TEDHE);
  assert.equal((await helper.session.removeLink(c)).code, "NOT_ALLOWED");
  assert.equal((await helper.session.proposeLink(c, { productId: "red-bull" })).code, "NOT_ALLOWED");
  assert.equal((await owner.session.removeLink(await owner.scan(TEDHE))).ok, true);
});
test("storage failure saves nothing, says so, and the retry saves once", async () => {
  const s = await shop();
  const c = await s.scan(TEDHE), p = (await s.session.proposeLink(c, { productId: "tedhe" })).proposal;
  const real = s.store.append.bind(s.store);
  s.store.append = async () => { throw new StoreError("STORAGE_FAILED"); };
  assert.equal((await s.session.confirmLink(p.proposalId, { checked: p.checks })).code, "STORAGE_FAILED");
  // This time it is written, but the answer is lost.
  s.store.append = async (...a) => { await real(...a); throw new StoreError("STORAGE_FAILED"); };
  assert.equal((await s.session.confirmLink(p.proposalId, { checked: p.checks })).ok, false);
  s.store.append = real;
  assert.equal((await s.session.confirmLink(p.proposalId, { checked: p.checks })).ok, true);
  assert.equal((await s.store.eventsFor("shop-1", KEY)).length, 1);
  s.store.eventsFor = async () => { throw new StoreError("STORAGE_FAILED"); };
  assert.equal((await s.scan(TEDHE)).code, "STORAGE_FAILED");
});
test("a short barcode needs its printed digits typed before it is linked", async () => {
  const s = await shop(), raw = { text: "01234565", format: "UPCE" };
  const c = await s.scan(raw);
  assert.equal((await s.session.useOnce(c, { productId: "tedhe" })).code, "CHECK_FIRST");
  assert.equal((await s.link(c, "tedhe", null, TEDHE.text)).code, "DIGITS_DO_NOT_MATCH");
  assert.equal((await s.link(c, "tedhe", null, "01234565")).ok, true);
});
test("one item may have several confirmed barcodes", async () => {
  const s = await shop();
  await s.link(await s.scan(TEDHE), "tedhe");
  assert.equal((await s.link(await s.scan(OTHER), "tedhe")).ok, true);
  for (const raw of [TEDHE, OTHER]) assert.equal((await s.scan(raw)).productId, "tedhe");
});
test("a list that finishes loading after the scan is used for the check", async () => {
  const { list } = await import("./v2-helpers.mjs");
  const ready = await list(), late = { state: "loading", get: () => null };
  const s = await shop({ catalogue: late });
  const c = await s.scan(RED_BULL);
  assert.ok(c.warnings.includes("CATALOGUE_UNAVAILABLE"));
  Object.assign(late, { state: "ready", get: (g) => ready.get(g) });
  const p = await s.session.proposeLink(c, { productId: "tedhe" });
  assert.deepEqual(p.proposal.checks, ["CATALOGUE_NAME_DIFFERS"]);
});
test("a one-time choice that contradicts the list is reported to the app", async () => {
  const s = await shop();
  const c = await s.scan(RED_BULL);
  const u = await s.session.useOnce(c, { productId: "tedhe" });
  assert.deepEqual(u.handoff.warnings, ["CATALOGUE_NAME_DIFFERS"]);
  assert.equal((await s.store.eventsFor("shop-1", "gtin:00000090162602")).length, 0);
});
test("random work on three phones: never a silent winner, always the same answer", async () => {
  let seed = 20261225;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const seen = {};
  for (let round = 0; round < 150; round++) {
    const phones = [];
    for (const tag of ["a", "b", "c"]) phones.push(await shop({ tag }));
    for (let step = 0; step < 8; step++) {
      const s = phones[rnd(3)], c = await s.scan(TEDHE);
      const what = rnd(4);
      if (what < 2) await s.link(c, ["tedhe", "red-bull", "red-label"][rnd(3)]);
      else if (what === 2) await s.session.removeLink(c);
      else await receiveEvents(phones[rnd(3)].store, "shop-1", await s.store.eventsFor("shop-1", KEY));
    }
    const all = (await Promise.all(phones.map((s) => s.store.eventsFor("shop-1", KEY)))).flat();
    const answers = [];
    for (const s of phones) {
      const mixed = [...all].sort(() => rnd(3) - 1);
      await receiveEvents(s.store, "shop-1", mixed);
      const c = await s.scan(TEDHE);
      answers.push(c.lookupStatus + c.productId);
      seen[c.lookupStatus] = (seen[c.lookupStatus] ?? 0) + 1;
      // Independent check: open links are those no event names as replaced.
      const events = await s.store.eventsFor("shop-1", KEY);
      const open = events.filter((e) => !events.some((x) => x.parents.includes(e.eventId)));
      const meanings = new Set(open.map((e) => e.productId ?? "none"));
      if (c.lookupStatus === "LINKED") assert.deepEqual([...meanings], [c.productId]);
      if (meanings.size > 1) assert.equal(c.lookupStatus, "CONFLICT");
    }
    assert.equal(new Set(answers).size, 1);
  }
  for (const k of ["LINKED", "CONFLICT", "UNKNOWN"]) assert.ok(seen[k] > 10, k + JSON.stringify(seen));
});
test("events: arrival order never matters and damaged ones are refused", async () => {
  const link = (eventId, productId, parents = []) => ({ eventId, shopId: "shop-1", key: KEY, type: "LINK", parents, productId, variantId: null, product: { name: productId }, verificationStatus: "confirmed", createdAt: eventId });
  const h = [link("1", "a"), link("2", "b", ["1"]), { ...link("3", "x", ["2"]), type: "UNLINK" }, link("4", "c", ["3"])];
  const orders = [[0, 1, 2, 3], [3, 2, 1, 0], [2, 0, 3, 1]];
  for (const o of orders) {
    const v = mappingView(o.map((i) => h[i]));
    assert.deepEqual([v.status, v.link.productId, v.version], ["active", "c", 4]);
  }
  const record = mappingRecord(h);
  assert.deepEqual([record.active, record.conflictStatus, record.normalizedGTIN, record.mappingVersion], [true, "none", "08909081007224", 4]);
  // Two events that claim to replace each other settle nothing.
  assert.equal(mappingView([link("1", "a", ["2"]), link("2", "a", ["1"])]).status, "conflict");
  const store = new MemoryStore();
  const r = await receiveEvents(store, "shop-1", [h[0], h[0], { ...h[0], productId: "z" }, null, {}, { ...h[1], key: "gtin:1" }, { ...h[1], parents: ["2"] }, { ...h[1], product: {} }, { ...h[1], type: "DELETE" }]);
  assert.deepEqual([r.added, r.duplicate, r.rejected.length], [1, 1, 7]);
});
test("no network, camera or page is used by the engine", async () => {
  const { readFileSync } = await import("node:fs");
  const code = readFileSync(".lab/v2.mjs", "utf8");
  for (const word of ["fetch(", "XMLHttpRequest", "WebSocket", "document.", "getUserMedia", "sendBeacon", "toBlob"]) assert.ok(!code.includes(word), word);
});
