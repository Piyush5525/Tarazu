// Measures lookups with made-up links in a throwaway database on this device.
import { checkDigit } from "../../.reference/shared/core/shop/gtin.ts";
import { IdbStore } from "./store.js";
import { mappingView } from "./mappings.js";
import { decide } from "./decide.js";
import { identify } from "./normalize.js";

export const madeUpCode = (i) => {
  const body = "890" + String(i).padStart(9, "0");
  return body + checkDigit(body);
};
export function madeUpShop(n) {
  const events = [],
    products = [];
  for (let i = 0; i < n; i++) {
    const productId = "p" + i,
      name = "Practice item " + i;
    products.push({ shopId: "speed", productId, name, active: true });
    events.push({
      shopId: "speed",
      eventId: "e" + i,
      key: "gtin:0" + madeUpCode(i),
      type: "LINK",
      parents: [],
      productId,
      variantId: null,
      product: { name },
      source: "person",
      verificationStatus: "confirmed",
    });
  }
  return { events, products };
}
export function summary(times) {
  const s = [...times].sort((a, b) => a - b),
    at = (q) => +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2);
  return { lookups: s.length, medianMs: at(0.5), p95Ms: at(0.95), worstMs: at(1) };
}
/** Exactly the steps of a real lookup, half known and half unknown codes. */
export async function speed({ catalogue, sizes = [100, 1000, 10000], lookups = 300 }) {
  const out = [];
  for (const n of sizes) {
    const name = "tarazu-v2-speed-" + n;
    const store = new IdbStore(name);
    await store.destroy(); // left over from an interrupted run
    try {
      const { events, products } = madeUpShop(n);
      const t0 = performance.now();
      await store.fill(events, products);
      const fillMs = Math.round(performance.now() - t0);
      await store.close();
      const once = async (i) => {
        const start = performance.now();
        const identity = identify({ text: madeUpCode(i), format: "EAN13" });
        const view = mappingView(await store.eventsFor("speed", identity.key));
        const linked = view.link && (await store.product("speed", view.link.productId));
        const c = decide({ attemptId: "speed", revision: 1, shopId: "speed", identity, view, linked, listed: catalogue.get(identity.gtin14), catalogueState: catalogue.state });
        if ((c.lookupStatus === "LINKED") !== i < n) throw Error("wrong answer");
        return performance.now() - start;
      };
      const firstMs = +(await once(0)).toFixed(2); // includes opening the database
      const times = [];
      for (let k = 0; k < lookups; k++)
        times.push(await once(k % 2 ? n + k : (k * 7919) % n));
      out.push({ products: n, fillMs, firstMs, ...summary(times) });
    } finally {
      await store.destroy();
    }
  }
  return { sizes: out };
}
