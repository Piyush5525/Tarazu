import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Catalogue, CatalogueLoader, NEVER_KNOWN, importEvent, receiveEvents, validateCandidate, compareWithCatalogue, itemOf } from "../.lab/v2.mjs";
import { shop, list, ROWS, META, TEDHE, RED_BULL, OTHER } from "./v2-helpers.mjs";

test("unknown, suggested, linked: a suggestion never names a shop product", async () => {
  const s = await shop();
  const unknown = await s.scan(TEDHE);
  assert.equal(unknown.lookupStatus, "UNKNOWN");
  assert.equal(unknown.reason, "NO_VERIFIED_MAPPING");
  const hint = await s.scan(RED_BULL);
  assert.equal(hint.lookupStatus, "SUGGESTED");
  assert.equal(hint.productId, null);
  assert.deepEqual([hint.productName, hint.brand, hint.packSize, hint.unit, hint.source], ["Red Bull Energy Drink", "Red Bull", 250, "ml", "public_catalogue"]);
  assert.equal((await s.link(hint, "red-bull")).ok, true);
  const linked = await s.scan(RED_BULL);
  assert.deepEqual([linked.lookupStatus, linked.productId, linked.source], ["LINKED", "red-bull", "shop_link"]);
  assert.deepEqual(linked.warnings, []);
});
test("missing brand and pack size stay null, and nothing unknown is invented", async () => {
  const s = await shop();
  for (const raw of [OTHER, RED_BULL, TEDHE, { text: "ABC-123", format: "Code128" }]) {
    const c = await s.scan(raw);
    for (const k of NEVER_KNOWN) assert.equal(c[k], null, k);
    assert.equal(c.requiresConfirmation, true);
  }
  const c = await s.scan(OTHER);
  assert.deepEqual([c.brand, c.packSize, c.unit, c.variant, c.category], [null, null, null, null, null]);
});
test("shop labels resolve only inside the shop and are never named by the list", async () => {
  const rows = [["02000000000008", "Some community name", "", "", "", "", "", "", ""]];
  const s = await shop({ catalogue: await list(rows) });
  for (const raw of [{ text: "2000000000008", format: "EAN13" }, { text: "(01)02000000000008", format: "Code128" }]) {
    const c = await s.scan(raw);
    assert.deepEqual([c.lookupStatus, c.productName], ["SHOP_LABEL", null]);
  }
  assert.equal((await s.link(await s.scan({ text: "ABC-123", format: "Code128" }), "tedhe")).ok, true);
  assert.equal((await s.scan({ text: "ABC-123", format: "Code128" })).productId, "tedhe");
});
test("a wrong community entry warns but does not overwrite the shop's item", async () => {
  const s = await shop({ catalogue: await list([["08909081007224", "Shampoo", "Someone", "", "", "", "", "", ""]]) });
  assert.equal((await s.link(await s.scan(TEDHE), "tedhe")).ok, true);
  const c = await s.scan(TEDHE);
  assert.deepEqual([c.lookupStatus, c.productName], ["LINKED", "Tedhe Medhe"]);
  assert.ok(c.warnings.includes("CATALOGUE_NAME_DIFFERS"));
});
test("comparison with the list: name, brand, size, or honestly unknown", () => {
  const rb = { productName: "Red Bull Energy Drink", brand: "Red Bull", packSize: 250, unit: "ml" };
  const check = (p) => compareWithCatalogue(itemOf(p), rb, "ready");
  assert.deepEqual(check({ name: "Red Bull", brand: "Red Bull", packSize: 0.25, packUnit: "l" }), []);
  assert.deepEqual(check({ name: "Red Bull", packSize: 473, packUnit: "ml" }), ["CATALOGUE_PACK_SIZE_DIFFERS"]);
  assert.deepEqual(check({ name: "Tedhe Medhe", brand: "Bingo" }), ["CATALOGUE_NAME_DIFFERS"]);
  // They share the word "Red", so only the brand gives it away.
  assert.deepEqual(check({ name: "Red Label Tea", brand: "Brooke Bond" }), ["CATALOGUE_BRAND_DIFFERS"]);
  assert.deepEqual(check({ name: "रेड बुल" }), ["NAME_CANNOT_BE_COMPARED"]);
});
test("different variants of one product are different links", async () => {
  const s = await shop();
  await s.link(await s.scan(TEDHE), "tedhe", "masala");
  const c = await s.scan(TEDHE);
  assert.equal(c.variantId, "masala");
  const p = await s.session.proposeLink(c, { productId: "tedhe", variantId: "salted" });
  assert.ok(p.proposal.checks.includes("REPLACES_A_LINK"));
});
test("similar names never match: only the exact number counts", async () => {
  const s = await shop({ catalogue: await list([["08909081003776", "Tedhe Medhe Masala Tadka", "Bingo", "", "", "", "", "", ""]]) });
  const c = await s.scan(TEDHE);
  assert.deepEqual([c.lookupStatus, c.productName, c.options.length], ["UNKNOWN", null, 0]);
});
test("a missing or damaged list never blocks shop links and is admitted", async () => {
  const cases = {
    missing: new CatalogueLoader(async () => { throw Error("offline"); }),
    damaged: new CatalogueLoader(async () => "{\"meta\":"),
  };
  for (const [state, catalogue] of Object.entries(cases)) {
    await catalogue.ready;
    assert.equal(catalogue.state, state);
    const s = await shop({ catalogue });
    const c = await s.scan(RED_BULL);
    assert.equal(c.lookupStatus, "UNKNOWN");
    assert.ok(c.warnings.includes("CATALOGUE_UNAVAILABLE"));
    await s.link(c, "red-bull");
    assert.equal((await s.scan(RED_BULL)).lookupStatus, "LINKED");
  }
});
test("the list is refused whole when one row is wrong", () => {
  const parse = (rows, meta = META) => () => Catalogue.parse(JSON.stringify({ meta, rows }));
  assert.doesNotThrow(parse(ROWS));
  const bad = [
    [], [ROWS[1], ROWS[0]], [ROWS[0], ROWS[0]], [["00000090162603", ...ROWS[0].slice(1)]],
    [[90162602, ...ROWS[0].slice(1)]], [ROWS[0].slice(0, 5)], [["00000090162602", " ", ...ROWS[0].slice(2)]],
  ];
  for (const rows of bad) assert.throws(parse(rows));
  assert.throws(parse(ROWS, { ...META, attribution: "" }));
  assert.throws(parse(ROWS, { ...META, schema: "other" }));
});
test("spreadsheet links are suggestions until a person confirms them", async () => {
  const s = await shop();
  const { event } = importEvent({ shopId: "shop-1", raw: TEDHE, product: { productId: "tedhe", name: "Tedhe Medhe" }, eventId: "x1", createdAt: "2026-12-25" });
  assert.equal((await receiveEvents(s.store, "shop-1", [event])).added, 1);
  const c = await s.scan(TEDHE);
  assert.deepEqual([c.lookupStatus, c.productId, c.source, c.options[0].productId], ["SUGGESTED", null, "shop_import", "tedhe"]);
  assert.equal((await s.link(c, "tedhe")).ok, true);
  assert.equal((await s.scan(TEDHE)).lookupStatus, "LINKED");
  assert.equal(importEvent({ shopId: "shop-1", raw: { text: "8909081007225", format: "EAN13" }, product: {} }).ok, false);
});
test("the contract refuses invented prices, products and unknown fields", async () => {
  const c = await (await shop()).scan(TEDHE);
  assert.deepEqual(validateCandidate(c), []);
  for (const wrong of [{ mrpPaise: 2000 }, { productId: "p" }, { requiresConfirmation: false }, { normalizedGTIN: 8909081007224 }, { extra: 1 }, { lookupStatus: "LINKED" }])
    assert.notDeepEqual(validateCandidate({ ...c, ...wrong }), [], JSON.stringify(wrong));
  assert.notDeepEqual(validateCandidate(null), []);
});
test("the examples in docs/HANDOFF.md are valid and show every outcome", () => {
  const found = [...readFileSync("docs/HANDOFF.md", "utf8").matchAll(/```json\r?\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1])).filter((x) => x.lookupStatus);
  for (const c of found) assert.deepEqual(validateCandidate(c), [], c.lookupStatus);
  assert.equal(new Set(found.map((c) => c.lookupStatus)).size, 7);
});
test("the real public list, when set up: every row is found by its own number", () => {
  const cat = Catalogue.parse(readFileSync(".lab/catalogue.json", "utf8"));
  assert.equal(cat.size, 22008);
  const rows = JSON.parse(readFileSync(".lab/catalogue.json", "utf8")).rows;
  for (const r of rows) assert.equal(cat.get(r[0])?.gtin14, r[0]);
  assert.equal(cat.get("08909081007224"), null);
  assert.equal(cat.get("00000090162602").brand, "Red Bull");
});
