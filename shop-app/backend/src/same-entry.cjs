/* The same sale or the same stock saved on different phones: keep one, remove the rest.
   Pure rules, no screen and no storage, so the phones, the page and the backend all reach the same answer in any order.
   entry: { id, kind: 'sale' | 'stock', device, at (milliseconds), mode, lines: [{ item, qty, price, exp }], kept } */
(function (g) {
  const WINDOW = { sale: 2 * 60e3, stock: 30 * 60e3 };
  const print = e => e.kind + '#' + e.lines.map(l => [String(l.item).toLowerCase().trim(), l.qty, l.price, l.exp || ''].join('|')).sort().join('+');
  const pays = (a, b) => a.mode === b.mode || [a.mode, b.mode].some(m => !m || m === 'Not recorded'); // one phone may not have chosen how they paid
  function findSame(entries, win = WINDOW) {
    const groups = new Map(), out = [];
    for (const e of entries) { if (!e.lines?.length) continue; const k = print(e); groups.has(k) ? groups.get(k).push(e) : groups.set(k, [e]); }
    for (const list of groups.values()) {
      list.sort((a, b) => a.at - b.at || (String(a.id) < String(b.id) ? -1 : 1)); const keep = []; // the earliest one stays
      for (const e of list) {
        // one real sale can explain only one entry per phone, so two real sales on the same phone both stay
        const k = e.kept ? null : keep.find(k => k.e.device !== e.device && !k.seen.has(e.device) && e.at - k.e.at <= win[e.kind] && pays(k.e, e));
        if (k) { k.seen.add(e.device); out.push({ remove: e.id, keep: k.e.id }); } else keep.push({ e, seen: new Set([e.device]) });
      }
    }
    return out;
  }
  const api = { findSame, WINDOW }; if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.SameEntry = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
