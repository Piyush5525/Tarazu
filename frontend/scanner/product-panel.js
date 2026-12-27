// Developer test panel for V2 on the lab page. Not the shop app's screen.
// Text from the public list is only ever set as text, never as HTML.
import {
  ScanSession,
  IdbStore,
  CatalogueLoader,
  MUST_CHECK,
  identify,
  receiveEvents,
  mappingView,
  validateCandidate,
} from "../../backend/products/engine.js";
export * from "../../backend/products/engine.js";
export { speed, madeUpShop } from "../../backend/products/speed.js";
import { speed } from "../../backend/products/speed.js";

const SHOPS = ["practice-shop-A", "practice-shop-B"];
// Practice items so a first test needs no typing. Not linked to any barcode.
const STARTERS = [
  { productId: "p-red-bull", name: "Red Bull Energy Drink", brand: "Red Bull", packSize: 250, packUnit: "ml" },
  { productId: "p-tedhe-medhe", name: "Tedhe Medhe", brand: "Bingo" },
  { productId: "p-lays-cream-onion", name: "Lay's Cream & Onion", brand: "Lay's" },
  { productId: "p-maggi", name: "Maggi Noodles", brand: "Maggi" },
];
const SAY = {
  LINKED: "Linked in this shop",
  SUGGESTED: "Suggestion only, not confirmed",
  UNKNOWN: "Not known",
  SHOP_LABEL: "Shop's own number",
  CONFLICT: "Conflict: linked to different items",
  INVALID: "Not a usable barcode",
  AMBIGUOUS: "More than one barcode. Show one packet",
  COMPARE_DIGITS: "Short barcode. Do these digits match the packet exactly?",
  LABEL_LOOKS_LIKE_DAMAGED_BARCODE: "This looks like a damaged product barcode. Is it really the shop's own label?",
  CATALOGUE_NAME_DIFFERS: "The public list has a different name for this barcode. Is the item right?",
  CATALOGUE_BRAND_DIFFERS: "The public list has a different brand. Is the item right?",
  CATALOGUE_PACK_SIZE_DIFFERS: "The public list has a different pack size. Is the size right?",
  NOT_IN_CATALOGUE: "The public list does not have this barcode, so nothing can check your choice. Is the name on the packet the same as the item above?",
  NAME_CANNOT_BE_COMPARED: "The name cannot be compared with the public list. Is the item right?",
  CATALOGUE_UNAVAILABLE: "The public list is not available, so your choice cannot be checked. Is the item right?",
  LINK_WAS_REMOVED: "Someone took a link off this barcode earlier.",
  ITEM_NOT_AVAILABLE: "The linked item is no longer in this shop.",
  RESOLVES_CONFLICT: "This settles the conflict for this barcode.",
  REPLACES_A_LINK: "This replaces the item this barcode opens now.",
  SHOP_LABEL_ONLY: "This number is only valid in this shop.",
  ITEM_HAS_ANOTHER_BARCODE: "This item already has a different barcode. Is this really the same item, flavour and size?",
  STALE: "Something changed. Scan again.",
  MAPPING_CHANGED: "The link changed in the meantime. Scan again.",
  STORAGE_FAILED: "This phone could not read or save the links. Nothing was changed. Try again.",
  DIGITS_DO_NOT_MATCH: "The digits do not match. Nothing was saved.",
  CHECK_FIRST: "Tick every check first.",
  ALREADY_LINKED: "This barcode already opens this item.",
  ALREADY_USED: "This scan was already used for another item. Scan again.",
  NO_BARCODE_ACCEPTED: "No barcode was accepted. Nothing was looked up.",
};
const say = (code) => SAY[code] ?? code;

function make(tag, text, props = {}) {
  const e = Object.assign(document.createElement(tag), props);
  if (text !== null && text !== undefined) e.textContent = text;
  return e;
}
const button = (text, onclick, className = "") =>
  make("button", text, { onclick, className, type: "button" });
const sizeOf = (i) => (i.packSize ? i.packSize + " " + (i.unit ?? "") : null);
const nameOf = (i) =>
  [i.productName, i.variant, sizeOf(i)].filter(Boolean).join(" · ");

export function productPanel(root) {
  const store = new IdbStore();
  const catalogue = new CatalogueLoader(async () => {
    const r = await fetch("./catalogue.json");
    if (!r.ok) throw Error("missing");
    return r.text();
  });
  const log = [];
  const session = new ScanSession({
    shopId: SHOPS[0],
    store,
    catalogue,
    person: "lab-tester",
    deviceId: "this-phone",
    mayCorrect: true,
    onWithdraw: () => note("The item given for this scan was taken back."),
  });
  let shown = false,
    attempt = null,
    entry = null,
    current = null,
    timing = null;

  const shop = make("select", null, { id: "p-shop" });
  shop.append(...SHOPS.map((s) => make("option", s)));
  const list = make("small", "Public list: loading…", { id: "p-list" });
  const card = make("div", null, { id: "p-card" });
  const message = make("p", "", { id: "p-note" });
  message.setAttribute("role", "status");
  const tools = make("details");
  const save = button("Download V2 results", download, "alt");
  save.id = "p-save";
  save.disabled = true;
  root.append(
    make("label", "Practice shop", { htmlFor: "p-shop" }),
    shop,
    list,
    message,
    card,
    save,
    tools,
  );
  buildTools();
  const note = (text) => (message.textContent = text);

  catalogue.ready.then(() => {
    list.textContent =
      catalogue.state === "ready"
        ? "Public list: " + catalogue.catalogue.size + " products. "
        : "Public list " + catalogue.state + ". Lookup works without names.";
    if (catalogue.state !== "ready") return;
    list.append(
      make("span", catalogue.catalogue.meta.attribution + " "),
      make("a", "Licence", { href: "./catalogue-licence.txt", target: "_blank" }),
    );
  });
  shop.onchange = () => {
    session.setShop(shop.value);
    clear("Shop changed. Scan again.");
    seed();
  };
  async function seed() {
    const shopId = session.shopId;
    try {
      if ((await store.products(shopId)).length) return;
      for (const p of STARTERS)
        await store.putProduct({ ...p, shopId, active: true });
    } catch {
      note(say("STORAGE_FAILED"));
    }
  }
  function clear(text = "") {
    attempt = current = entry = null;
    card.replaceChildren();
    note(text);
  }
  const ref = () => ({
    attemptId: current.attemptId,
    revision: current.revision,
  });
  const record = (action, result) =>
    entry?.actions.push({ action, result: result.ok ? "ok" : result.code });

  function facts(box, item, title) {
    const rows = [
      ["Brand", item.brand],
      ["Variant", item.variant],
      ["Pack", sizeOf(item)],
    ];
    box.append(make("div", title ?? item.productName ?? "No name", { className: "name" }));
    for (const [k, v] of rows) box.append(make("div", k + ": " + (v ?? "not known")));
  }
  function ticks(box, codes) {
    return codes.map((code) => {
      const input = make("input", null, { type: "checkbox", value: code });
      const label = make("label", null, { className: "warn" });
      label.append(input, say(code));
      box.append(label);
      return input;
    });
  }
  const ticked = (inputs) => inputs.filter((i) => i.checked).map((i) => i.value);

  function render(c) {
    current = c;
    const box = make("div", null, { className: "card " + c.lookupStatus, id: "p-result" });
    box.dataset.status = c.lookupStatus;
    box.append(make("strong", say(c.lookupStatus)));
    if (c.rawBarcode !== null) {
      box.append(
        make("div", c.rawBarcode, { className: "digits", id: "p-digits" }),
        make("small", "Compare with the packet · " + c.format + " · GTIN " + (c.normalizedGTIN ?? "none")),
      );
    }
    if (c.productName) facts(box, c);
    box.append(make("small", "Source: " + c.source + " · " + c.reason));
    const must = c.warnings.filter((w) => MUST_CHECK.includes(w));
    for (const w of c.warnings)
      if (!must.includes(w)) box.append(make("div", say(w), { className: "warn" }));
    card.replaceChildren(box);
    if (["INVALID", "AMBIGUOUS"].includes(c.lookupStatus)) {
      box.append(make("p", "Scan again with one whole barcode in view."));
      return;
    }
    if (c.lookupStatus === "LINKED") {
      const checks = ticks(box, must);
      box.append(
        button("Yes, use for this scan", () => use(null, ticked(checks))),
        button("Wrong item?", wrong, "danger"),
      );
    }
    if (c.options.length) {
      box.append(make("strong", "This barcode is linked to:"));
      for (const o of c.options) box.append(make("div", "• " + nameOf(o)));
    }
    if (c.lookupStatus === "CONFLICT")
      box.append(button("Take all links off this barcode", wrong, "danger"));
    box.append(
      button(
        c.lookupStatus === "LINKED" ? "Choose a different item" : "Choose the item",
        () => choose(must),
        "alt",
      ),
      button("Cancel", () => {
        session.cancel();
        clear("Cancelled. Nothing was saved.");
      }, "alt"),
    );
  }

  async function choose(must) {
    const mine = current;
    let items;
    try {
      items = (await store.products(session.shopId)).filter((p) => p.active !== false);
    } catch {
      return note(say("STORAGE_FAILED"));
    }
    if (current !== mine) return;
    const box = make("div", null, { className: "card", id: "p-choose" });
    const select = make("select", null, { id: "p-item" });
    select.append(make("option", "Choose…", { value: "" }));
    for (const p of items.sort((a, b) => a.name.localeCompare(b.name)))
      select.append(
        make("option", [p.name, p.variant, p.packSize && p.packSize + " " + (p.packUnit ?? "")].filter(Boolean).join(" · "), { value: p.productId }),
      );
    box.append(make("strong", "Which item is the packet?"), select);
    const checks = ticks(box, must);
    const next = make("div", null, { id: "p-link" });
    select.onchange = () => {
      next.replaceChildren();
    };
    box.append(
      button("Use for this scan only", () => {
        if (!select.value) return note("Choose an item first.");
        return use(select.value, ticked(checks));
      }),
      button("Save this link for next time…", () => {
        if (!select.value) return note("Choose an item first.");
        return propose(select.value, next);
      }, "alt"),
      next,
      make("small", "Item not in the list? Add it under Test tools below."),
    );
    card.querySelector("#p-choose")?.remove();
    card.append(box);
    box.scrollIntoView({ block: "nearest" });
  }

  async function use(productId, checked) {
    const r = await session.useOnce(ref(), { productId, checked });
    record(productId ? "use-chosen" : "use-linked", r);
    if (!r.ok) return note(say(r.code));
    if (entry) entry.handoffs = new Set([...(entry.handoffs ?? []), r.handoff.handoffId]);
    note("Given to the app for this scan only: " + nameOf(r.handoff.item) + ". No link was saved." + (r.handoff.warnings.some((w) => MUST_CHECK.includes(w)) ? " Careful: the public list has different details for this barcode." : ""));
  }
  async function propose(productId, box) {
    const r = await session.proposeLink(ref(), { productId });
    record("propose-link", r);
    if (!r.ok) return note(say(r.code));
    const p = r.proposal;
    box.replaceChildren(make("strong", "Save this link?"));
    box.append(make("div", p.barcode, { className: "digits" }));
    facts(box, p.item);
    if (p.listed) box.append(make("div", "Public list says: " + nameOf(p.listed) + (p.listed.brand ? " (" + p.listed.brand + ")" : "")));
    if (p.replaces.length) box.append(make("div", "Now opens: " + p.replaces.join(", ")));
    if (p.otherBarcodes.length) box.append(make("div", "Its other barcode: " + p.otherBarcodes.join(", ")));
    const checks = ticks(box, p.checks);
    const typed = make("input", null, { id: "p-typed", inputMode: "numeric", placeholder: "Type the digits printed on the packet" });
    if (p.needsTypedDigits) box.append(typed);
    const go = button("Save link permanently", async () => {
      go.disabled = true;
      const s = await session.confirmLink(p.proposalId, { checked: ticked(checks), typedDigits: typed.value });
      go.disabled = false;
      record("save-link", s);
      if (!s.ok) return note(say(s.code));
      if (s.candidate) render(s.candidate);
      note("Link saved. The next scan of this barcode opens this item.");
    });
    go.id = "p-confirm";
    box.append(go, button("Do not save", () => box.replaceChildren(), "alt"));
    box.scrollIntoView({ block: "nearest" });
  }
  async function wrong() {
    if (!confirm("Take this barcode off the item? The history is kept.")) return;
    const r = await session.removeLink(ref());
    record("wrong-item", r);
    if (!r.ok) return note(say(r.code));
    if (r.candidate) render(r.candidate);
    note("Link taken off. Choose the right item, or cancel.");
  }

  function buildTools() {
    tools.append(make("summary", "Test tools"));
    const f = Object.fromEntries(
      [["name", "Item name"], ["brand", "Brand"], ["variant", "Flavour or variant"], ["packSize", "Pack size, number only"]].map(
        ([k, placeholder]) => [k, make("input", null, { id: "p-new-" + k, placeholder })],
      ),
    );
    f.packSize.inputMode = "decimal";
    const unit = make("select", null, { id: "p-new-unit" });
    unit.append(...["g", "kg", "ml", "l"].map((u) => make("option", u)));
    const add = button("Add item to this practice shop", async () => {
      const name = f.name.value.trim(),
        size = f.packSize.value.trim();
      if (!name || (size && !(Number(size) > 0)))
        return note("Give a name, and a pack size as a number or leave it empty.");
      try {
        await store.putProduct({
          shopId: session.shopId,
          productId: "p-" + crypto.randomUUID(),
          name,
          brand: f.brand.value.trim() || null,
          variant: f.variant.value.trim() || null,
          packSize: size ? Number(size) : null,
          packUnit: size ? unit.value : null,
          active: true,
        });
      } catch {
        return note(say("STORAGE_FAILED"));
      }
      for (const i of Object.values(f)) i.value = "";
      card.querySelector("#p-choose")?.remove();
      note("Item added. Tap Choose the item again.");
    });
    add.id = "p-add";
    const other = button("Pretend another phone linked this barcode to a different item", pretend, "alt");
    other.id = "p-pretend";
    const speed = button("Run lookup speed test (about 30 seconds)", speedTest, "alt");
    speed.id = "p-speed";
    tools.append(...Object.values(f), unit, add, other, speed);
  }
  /** What sync would deliver: a link made by a phone that never saw ours. */
  async function pretend() {
    if (!current?.rawBarcode) return note("Scan a barcode first.");
    const identity = identify({ text: current.rawBarcode, format: current.format });
    if (!identity.ok) return note(say("INVALID"));
    const shopId = session.shopId;
    const { link } = mappingView(await store.eventsFor(shopId, identity.key));
    const item = (await store.products(shopId)).find((p) => p.active !== false && p.productId !== link?.productId);
    const r = await receiveEvents(store, shopId, [
      {
        eventId: crypto.randomUUID(),
        shopId,
        key: identity.key,
        type: "LINK",
        parents: [],
        productId: item.productId,
        variantId: null,
        product: { name: item.name, brand: item.brand ?? null, variant: item.variant ?? null, packSize: item.packSize ?? null, packUnit: item.packUnit ?? null },
        rawBarcode: identity.rawBarcode,
        barcodeFormat: identity.format,
        source: "person",
        verificationStatus: "confirmed",
        confirmedBy: "other-tester",
        deviceId: "other-phone",
        createdAt: new Date().toISOString(),
      },
    ]);
    session.cancel();
    clear(r.added ? "The other phone linked it to " + item.name + ". Scan the same packet again." : "Not added.");
  }
  async function speedTest(e) {
    e.target.disabled = true;
    note("Measuring… keep this page open.");
    try {

      timing = await speed({ catalogue });
      note("Lookup speed: " + timing.sizes.map((s) => s.products + " items: " + s.medianMs + " ms, slowest 5%: " + s.p95Ms + " ms").join(" · "));
      save.disabled = false;
    } catch (error) {
      note("Speed test failed: " + error.message);
    }
    e.target.disabled = false;
  }

  function download() {
    // Shop labels and item names stay out of the file.
    const attempts = log.map(({ handoffs, ...x }) => ({ ...x, handoffs: handoffs?.size ?? 0 }));
    const blob = new Blob(
      [JSON.stringify({ version: 1, build: "V2-product-lookup", catalogue: catalogue.state, attempts, timing }, null, 2)],
      { type: "application/json" },
    );
    const a = make("a", null, { href: URL.createObjectURL(blob), download: "tarazu-attempts-v2.json" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return {
    show(on) {
      shown = on;
      root.hidden = !on;
      session.cancel();
      clear(on ? "Scan one packet with the button above." : "");
      if (on) seed();
    },
    begin() {
      if (!shown) return;
      clear("Reading…");
      attempt = session.begin();
    },
    /** code: what V1 accepted, or null. seen: every raw reading of the attempt. */
    async finished({ code, seen }) {
      if (!shown || !attempt) return;
      const id = attempt,
        started = performance.now();
      const accepted = code === null ? null : (seen.find((r) => { const i = identify(r); return i.ok && i.code === code; }) ?? null);
      const r = await session.identify(id, { accepted, seen });
      if (attempt !== id || r.code === "STALE") return;
      entry = { attempt: log.length + 1, shop: SHOPS.indexOf(session.shopId) + 1, status: r.ok ? r.candidate.lookupStatus : r.code, lookupMs: +(performance.now() - started).toFixed(1), actions: [] };
      if (r.ok) {
        const c = r.candidate;
        Object.assign(entry, {
          gtin14: c.lookupStatus === "SHOP_LABEL" ? null : c.normalizedGTIN,
          format: c.format,
          source: c.source,
          reason: c.reason,
          warnings: c.warnings,
          contractProblems: validateCandidate(c),
        });
      }
      log.push(entry);
      save.disabled = false;
      if (!r.ok) {
        note(say(r.code));
        return entry;
      }
      note("");
      render(r.candidate);
      // For the lab's own results file. V2's file keeps no item.
      return { ...entry, opened: r.candidate.productId };
    },
    cancel() {
      if (!shown) return;
      session.cancel();
      clear("Camera stopped. Scan again.");
    },
  };
}
