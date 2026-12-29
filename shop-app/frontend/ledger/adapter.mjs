/* What Tara and the reports get: two calls that read, and nothing else (ShopReadAdapter, tarazu.shop-read/1).
   What a helper may not see is taken out by the ShopReader that wraps this. Always use it through a ShopReader. */
import { LedgerError } from './rules.mjs';
export function shopReadAdapter(ledger) {
  const own = ledger.shopId, person = () => ledger.person(), books = () => ledger.snapshot();
  return Object.freeze({
    viewer: async shopId => shopId === own ? person() : null,
    read: async shopId => { if (shopId !== own) throw new LedgerError('OTHER_SHOP'); return books(); }
  });
}
