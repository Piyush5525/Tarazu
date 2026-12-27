// Where links and the lab's practice items are kept. Two versions with the same
// methods: memory (tests) and IndexedDB (phone). The app can supply its own.
import { eventProblem, mappingView, sameHeads } from "./mappings.js";

export class StoreError extends Error {
  constructor(code, cause) {
    super(code, { cause });
    this.code = code;
  }
}
const canonical = (v) =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(
          Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : x,
  );
/** Shared rule: "add", "duplicate", or an error. Runs inside the transaction. */
function admit(event, existing, siblings, expectHeads) {
  if (existing) {
    if (canonical(existing) === canonical(event)) return "duplicate";
    throw new StoreError("EVENT_ID_REUSED");
  }
  // The link changed after the person looked at it: they must look again.
  if (expectHeads && !sameHeads(mappingView(siblings).heads, expectHeads))
    throw new StoreError("MAPPING_CHANGED");
  return "add";
}

export class MemoryStore {
  #events = new Map();
  #products = new Map();
  #id = (shopId, id) => JSON.stringify([shopId, id]);
  #where = (test) =>
    [...this.#events.values()].filter(test).map((e) => structuredClone(e));
  async eventsFor(shopId, key) {
    return this.#where((e) => e.shopId === shopId && e.key === key);
  }
  async eventsOfProduct(shopId, productId) {
    return this.#where((e) => e.shopId === shopId && e.productId === productId);
  }
  async append(event, { expectHeads = null } = {}) {
    const problem = eventProblem(event, event?.shopId);
    if (problem) throw new StoreError(problem);
    const id = this.#id(event.shopId, event.eventId);
    const siblings = this.#where(
      (e) => e.shopId === event.shopId && e.key === event.key,
    );
    const result = admit(event, this.#events.get(id), siblings, expectHeads);
    if (result === "add") this.#events.set(id, structuredClone(event));
    return result;
  }
  async product(shopId, productId) {
    return this.#products.get(this.#id(shopId, productId)) ?? null;
  }
  async products(shopId) {
    return [...this.#products.values()].filter((p) => p.shopId === shopId);
  }
  async putProduct(product) {
    this.#products.set(this.#id(product.shopId, product.productId), {
      ...product,
    });
  }
}

const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** IndexedDB in its own database. It never touches the app's ledger. */
export class IdbStore {
  #name;
  #opening = null;
  constructor(name = "tarazu-v2-lab") {
    this.#name = name;
  }
  #db() {
    return (this.#opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(this.#name, 1);
      request.onupgradeneeded = () => {
        const events = request.result.createObjectStore("events", {
          keyPath: ["shopId", "eventId"],
        });
        events.createIndex("code", ["shopId", "key"]);
        events.createIndex("product", ["shopId", "productId"]);
        request.result
          .createObjectStore("products", { keyPath: ["shopId", "productId"] })
          .createIndex("shop", "shopId");
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => this.close();
        db.onclose = () => (this.#opening = null);
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    }).catch((e) => {
      this.#opening = null; // a later try may succeed
      throw e;
    }));
  }
  /** Resolves only after the data is committed. Any failure saves nothing. */
  async #run(stores, mode, work) {
    try {
      const tx = (await this.#db()).transaction(stores, mode);
      const finished = new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error ?? Error("aborted"));
      });
      finished.catch(() => {});
      let result;
      try {
        result = await work(tx);
      } catch (e) {
        try {
          tx.abort();
        } catch {
          // the failing request already aborted it
        }
        throw e;
      }
      await finished;
      return result;
    } catch (e) {
      throw e instanceof StoreError ? e : new StoreError("STORAGE_FAILED", e);
    }
  }
  eventsFor(shopId, key) {
    return this.#run(["events"], "readonly", (tx) =>
      done(tx.objectStore("events").index("code").getAll([shopId, key])),
    );
  }
  eventsOfProduct(shopId, productId) {
    return this.#run(["events"], "readonly", (tx) =>
      done(
        tx.objectStore("events").index("product").getAll([shopId, productId]),
      ),
    );
  }
  async append(event, { expectHeads = null } = {}) {
    const problem = eventProblem(event, event?.shopId);
    if (problem) throw new StoreError(problem);
    return this.#run(["events"], "readwrite", async (tx) => {
      const events = tx.objectStore("events"),
        { shopId, eventId, key } = event;
      const existing = await done(events.get([shopId, eventId]));
      const siblings = await done(events.index("code").getAll([shopId, key]));
      const result = admit(event, existing, siblings, expectHeads);
      if (result === "add") await done(events.add(event));
      return result;
    });
  }
  async product(shopId, productId) {
    const found = await this.#run(["products"], "readonly", (tx) =>
      done(tx.objectStore("products").get([shopId, productId])),
    );
    return found ?? null;
  }
  products(shopId) {
    return this.#run(["products"], "readonly", (tx) =>
      done(tx.objectStore("products").index("shop").getAll(shopId)),
    );
  }
  putProduct(product) {
    return this.#run(["products"], "readwrite", (tx) =>
      done(tx.objectStore("products").put(product)),
    );
  }
  /** Fill a throwaway database for the speed test, in one transaction. */
  fill(events, products) {
    return this.#run(["events", "products"], "readwrite", async (tx) => {
      for (const e of events) tx.objectStore("events").add(e);
      for (const p of products) tx.objectStore("products").add(p);
    });
  }
  async close() {
    const opening = this.#opening;
    this.#opening = null;
    (await opening?.catch(() => null))?.close();
  }
  async destroy() {
    await this.close();
    await done(indexedDB.deleteDatabase(this.#name));
  }
}

/**
 * Take events from another phone or an import. Each is judged alone: a bad one
 * is reported and skipped, a repeated one changes nothing.
 */
export async function receiveEvents(store, shopId, events) {
  const out = { added: 0, duplicate: 0, rejected: [] };
  for (const e of events) {
    let code = eventProblem(e, shopId);
    if (!code)
      try {
        out[(await store.append(e)) === "add" ? "added" : "duplicate"]++;
        continue;
      } catch (error) {
        if (error.code !== "EVENT_ID_REUSED") throw error;
        code = error.code;
      }
    out.rejected.push({ eventId: e?.eventId ?? null, code });
  }
  return out;
}
