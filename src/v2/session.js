// One scan at a time, from accepted barcode to a person's decision. Using a
// product for this scan and saving a link are separate actions. Anything asked
// before the newest change is refused as STALE, however late it arrives.
import { decide, compareWithCatalogue, itemOf } from "./decide.js";
import { MUST_CHECK } from "./contract.js";
import { distinctCodes, identify, typedMatches } from "./normalize.js";
import { mappingView, sameHeads, sameItem } from "./mappings.js";

const no = (code, more) => ({ ok: false, code, ...more });

export class ScanSession {
  #o;
  #turn = 0; // goes up with every change that makes older answers wrong
  #attempt = null;
  #proposal = null;
  constructor({
    shopId,
    store,
    catalogue,
    person,
    deviceId,
    mayCorrect = false,
    newId = () => crypto.randomUUID(),
    now = () => new Date().toISOString(),
    onWithdraw = () => {},
  }) {
    this.#o = {
      shopId,
      store,
      catalogue,
      person,
      deviceId,
      mayCorrect,
      newId,
      now,
      onWithdraw,
    };
  }
  get shopId() {
    return this.#o.shopId;
  }
  #invalidate() {
    this.#turn++;
    this.#proposal = null;
  }
  /** Start a scan. Everything from the previous one stops being valid. */
  begin() {
    this.#invalidate();
    this.#attempt = { id: this.#o.newId(), revision: 0, candidate: null };
    return this.#attempt.id;
  }
  cancel() {
    this.#invalidate();
    this.#attempt = null;
  }
  setShop(shopId) {
    this.cancel();
    this.#o.shopId = shopId;
  }
  #isCurrent(attemptId, turn) {
    return this.#attempt?.id === attemptId && this.#turn === turn;
  }

  /**
   * accepted: the raw reading V1 accepted, or null
   * seen:     every raw reading in this attempt, to notice a second barcode
   */
  async identify(attemptId, { accepted, seen = [] }) {
    const a = this.#attempt;
    if (a?.id !== attemptId) return no("STALE");
    const codes = distinctCodes(accepted ? [accepted, ...seen] : seen);
    if (codes.length > 1) a.identity = null;
    else if (accepted) a.identity = identify(accepted);
    else {
      const bad = seen.map(identify).find((i) => !i.ok);
      // Nothing readable, or one code that V1 did not accept: no result.
      if (codes.length || !bad) return no("NO_BARCODE_ACCEPTED");
      a.identity = bad;
    }
    return this.#lookUp(a);
  }
  async #lookUp(a) {
    this.#invalidate();
    const turn = this.#turn,
      { shopId, store, catalogue } = this.#o,
      { identity } = a;
    let view = null,
      linked = null,
      listed = null;
    if (identity?.ok) {
      try {
        view = mappingView(await store.eventsFor(shopId, identity.key));
        if (view.link) linked = await store.product(shopId, view.link.productId);
      } catch (e) {
        // Links unreadable: say so. "Unknown" would invite a second link.
        return this.#isCurrent(a.id, turn)
          ? no("STORAGE_FAILED", { cause: e.code })
          : no("STALE");
      }
      listed = this.#listed(identity);
    }
    if (!this.#isCurrent(a.id, turn)) return no("STALE");
    a.view = view;
    a.listed = listed;
    a.candidate = decide({
      attemptId: a.id,
      revision: ++a.revision,
      shopId,
      identity,
      view,
      linked,
      listed,
      catalogueState: catalogue.state,
    });
    return { ok: true, candidate: a.candidate };
  }
  #listed(identity) {
    return identity.gtin14 && !identity.shopNumber
      ? this.#o.catalogue.get(identity.gtin14)
      : null;
  }
  #at({ attemptId, revision }) {
    const a = this.#attempt;
    return a?.candidate && a.id === attemptId && a.revision === revision
      ? a
      : null;
  }
  /** Links may have changed in another tab since they were shown. */
  async #unchanged(a) {
    const view = mappingView(
      await this.#o.store.eventsFor(this.#o.shopId, a.identity.key),
    );
    return sameHeads(view.heads, a.view.heads);
  }

  /**
   * Use a product for this scan only. Saves nothing. Without a productId the
   * linked product is used; otherwise the one a person picked.
   */
  async useOnce(ref, { productId = null, variantId = null, checked = [] } = {}) {
    const a = this.#at(ref);
    if (!a) return no("STALE");
    const c = a.candidate;
    if (["INVALID", "AMBIGUOUS"].includes(c.lookupStatus))
      return no("NOT_USABLE");
    const picked = productId !== null,
      target = picked ? { productId, variantId } : c;
    if (!target.productId) return no("CHOOSE_A_PRODUCT");
    const missing = c.warnings.filter(
      (w) => MUST_CHECK.includes(w) && !checked.includes(w),
    );
    if (missing.length) return no("CHECK_FIRST", { missing });
    if (a.used)
      return sameItem(a.used.item, target)
        ? { ok: true, handoff: a.used, repeated: true }
        : no("ALREADY_USED");
    const turn = this.#turn;
    let product, unchanged;
    try {
      product = await this.#o.store.product(this.#o.shopId, target.productId);
      unchanged = await this.#unchanged(a);
    } catch {
      return no("STORAGE_FAILED");
    }
    if (!this.#isCurrent(a.id, turn)) return no("STALE");
    if (!unchanged) return no("MAPPING_CHANGED");
    if (!product || product.active === false) return no("ITEM_NOT_AVAILABLE");
    // A second tap that was waiting at the same time gets the same answer.
    if (a.used) return this.useOnce(ref, { productId, variantId, checked });
    const item = itemOf({ ...product, variantId: target.variantId });
    const linked = c.lookupStatus === "LINKED" && sameItem(c, target);
    a.used = {
      handoffId: this.#o.newId(),
      candidate: c,
      item,
      basis: linked ? "LINKED_PRODUCT" : "PERSON_SELECTED",
      // How the person's choice compares with the public list, if it can be.
      warnings:
        linked || a.identity.shopNumber
          ? []
          : compareWithCatalogue(
              item,
              this.#listed(a.identity),
              this.#o.catalogue.state,
            ),
      checked: c.warnings.filter((w) => checked.includes(w)),
      confirmedBy: this.#o.person,
      confirmedAt: this.#o.now(),
    };
    return { ok: true, handoff: a.used };
  }

  /** Step 1 of saving a link: what would be saved, and what must be checked. */
  async proposeLink(ref, { productId, variantId = null }) {
    const a = this.#at(ref);
    if (!a) return no("STALE");
    if (!a.identity?.ok) return no("NOT_USABLE");
    this.#proposal = null; // a different choice cancels the earlier question
    const turn = ++this.#turn,
      { shopId, store, catalogue, mayCorrect } = this.#o;
    const target = { productId, variantId };
    let product, others;
    try {
      product = await store.product(shopId, productId);
      others = await this.#otherBarcodes(target, a.identity.key);
    } catch {
      return no("STORAGE_FAILED");
    }
    if (!this.#isCurrent(a.id, turn)) return no("STALE");
    if (!product || product.active === false) return no("ITEM_NOT_AVAILABLE");
    const { view, identity } = a;
    a.listed = this.#listed(identity); // it may have finished loading since
    const confirmed = view.link?.verificationStatus === "confirmed";
    if (view.status === "active" && confirmed && sameItem(view.link, target))
      return no("ALREADY_LINKED");
    const replaces = view.options.filter((o) => !sameItem(o, target));
    if (replaces.length && !mayCorrect) return no("NOT_ALLOWED");

    const item = itemOf({ ...product, variantId });
    const checks = a.candidate.warnings.filter((w) =>
      ["COMPARE_DIGITS", "LABEL_LOOKS_LIKE_DAMAGED_BARCODE"].includes(w),
    );
    if (view.status === "conflict") checks.push("RESOLVES_CONFLICT");
    else if (replaces.length) checks.push("REPLACES_A_LINK");
    if (view.status === "removed") checks.push("LINK_WAS_REMOVED");
    if (identity.shopNumber) checks.push("SHOP_LABEL_ONLY");
    else checks.push(...compareWithCatalogue(item, a.listed, catalogue.state));
    if (others.length) checks.push("ITEM_HAS_ANOTHER_BARCODE");
    this.#proposal = {
      id: this.#o.newId(),
      eventId: this.#o.newId(),
      attempt: a,
      turn,
      target,
      product,
      checks,
      createdAt: this.#o.now(),
      saving: null,
    };
    return {
      ok: true,
      proposal: {
        proposalId: this.#proposal.id,
        barcode: identity.code,
        item,
        listed: a.listed,
        replaces: replaces.map((o) => o.product.name),
        otherBarcodes: others,
        checks,
        needsTypedDigits: checks.includes("COMPARE_DIGITS"),
      },
    };
  }
  async #otherBarcodes({ productId, variantId }, key) {
    const { shopId, store } = this.#o;
    const keys = new Set(
      (await store.eventsOfProduct(shopId, productId))
        .map((e) => e.key)
        .filter((k) => k !== key && k.startsWith("gtin:")),
    );
    const out = [];
    for (const k of keys) {
      const { link } = mappingView(await store.eventsFor(shopId, k));
      if (
        link?.verificationStatus === "confirmed" &&
        sameItem(link, { productId, variantId })
      )
        out.push(k.slice(5));
    }
    return out;
  }
  /** Step 2: the person ticked every check and pressed Save. */
  async confirmLink(proposalId, { checked = [], typedDigits = "" } = {}) {
    const p = this.#proposal;
    if (!p || p.id !== proposalId) return no("STALE");
    const missing = p.checks.filter((c) => !checked.includes(c));
    if (missing.length) return no("CHECK_FIRST", { missing });
    if (
      p.checks.includes("COMPARE_DIGITS") &&
      !typedMatches(typedDigits, p.attempt.identity)
    )
      return no("DIGITS_DO_NOT_MATCH");
    // A double tap waits for the first save. A failed save may be tried again.
    p.saving ??= this.#save(p.attempt, {
      eventId: p.eventId, // the same on a retry, so it can never save twice
      createdAt: p.createdAt,
      type: "LINK",
      ...p.target,
      product: {
        name: p.product.name,
        brand: p.product.brand ?? null,
        variant: p.product.variant ?? null,
        packSize: p.product.packSize ?? null,
        packUnit: p.product.packUnit ?? null,
      },
      source: "person",
      verificationStatus: "confirmed",
      checked: p.checks,
    });
    const result = await p.saving;
    if (!result.saved) p.saving = null;
    return result;
  }
  /** "Wrong item?" Takes the code off. The old link stays in the history. */
  async removeLink(ref) {
    const a = this.#at(ref);
    if (!a) return no("STALE");
    if (!this.#o.mayCorrect) return no("NOT_ALLOWED");
    if (!["active", "conflict"].includes(a.view?.status))
      return no("NOTHING_TO_REMOVE");
    a.removing ??= this.#save(a, { eventId: this.#o.newId(), type: "UNLINK" });
    const result = await a.removing;
    a.removing = null;
    return result;
  }
  async #save(a, body) {
    const { shopId, store, person, deviceId, now } = this.#o,
      { identity, view } = a;
    try {
      await store.append(
        {
          createdAt: now(),
          ...body,
          shopId,
          key: identity.key,
          parents: view.heads,
          rawBarcode: identity.rawBarcode,
          barcodeFormat: identity.format,
          confirmedBy: person,
          deviceId,
        },
        { expectHeads: view.heads },
      );
    } catch (e) {
      return no(e.code ?? "STORAGE_FAILED", { saved: false });
    }
    // Tell the app to take back an item it was given under the old link.
    if (a.used && (body.type === "UNLINK" || !sameItem(a.used.item, body))) {
      this.#o.onWithdraw(a.used.handoffId);
      a.used = null;
    }
    // Saved. The old answer is out of date, so look the barcode up again,
    // unless the person has already moved on to another scan.
    if (this.#attempt !== a) return { ok: true, saved: true, candidate: null };
    const again = await this.#lookUp(a);
    return { ok: true, saved: true, candidate: again.candidate ?? null };
  }
}

/**
 * Links from a spreadsheet are unconfirmed and replace nothing. Where they
 * disagree with a link the shop has, the barcode becomes a conflict.
 */
export function importEvent({ shopId, raw, product, eventId, createdAt }) {
  const identity = identify(raw);
  if (!identity.ok) return no(identity.reason);
  return {
    ok: true,
    event: {
      eventId,
      shopId,
      key: identity.key,
      type: "LINK",
      parents: [],
      productId: product.productId,
      variantId: product.variantId ?? null,
      product: {
        name: product.name,
        brand: product.brand ?? null,
        variant: product.variant ?? null,
        packSize: product.packSize ?? null,
        packUnit: product.packUnit ?? null,
      },
      rawBarcode: identity.rawBarcode,
      barcodeFormat: identity.format,
      source: "import",
      verificationStatus: "unverified",
      confirmedBy: null,
      deviceId: null,
      createdAt,
    },
  };
}
