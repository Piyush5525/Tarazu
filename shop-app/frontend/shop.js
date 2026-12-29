/* The shop's sums for the screens. No screen code here.
   In the app the records come from the ledger: fill() puts them in, and saving goes through ledger/book.mjs, never through this file.
   seed(), receive(), sell(), reverse(), tidy() and putBack() change only this copy in memory. The tests use them; the app does not.
   Money is whole paise, dates are the shop's local dates. */
const Shop = (() => {
  const Same = typeof module !== 'undefined' && module.exports ? require('./same-entry.js') : SameEntry;
  const pad = n => String(n).padStart(2, '0');
  const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const date = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d || 1); };
  const add = (k, n) => { const d = date(k); d.setDate(d.getDate() + n); return key(d); };
  const gap = (a, b) => Math.round((date(b) - date(a)) / 864e5);
  const lastDay = (y, m) => new Date(y, m, 0).getDate(); // m is 1-12
  const india = () => new Date(Date.now() + 19800000).toISOString(); // the shop's day ends at midnight in India, whatever the computer's own zone
  const today = () => india().slice(0, 10);
  const monthsOn = n => { const d = date(today()); d.setDate(1); d.setMonth(d.getMonth() + n); return key(d).slice(0, 7); };

  const ean = s => { let t = 0; for (let i = 0; i < 12; i++) t += +s[i] * (i % 2 ? 3 : 1); return s + (10 - t % 10) % 10; };
  const validCode = c => {
    if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(c)) return false;
    let t = 0; [...c].reverse().slice(1).forEach((x, i) => { t += +x * (i % 2 ? 1 : 3); });
    return (10 - t % 10) % 10 === +c.at(-1);
  };

  const S = { products: [], batches: [], bills: new Map(), people: [], imports: [], entries: [], removed: [], no: 1000, seq: 0, dropped: 1, back: new Map(), codes: null, costs: true };
  let memo = new Map();
  const id = p => p + (++S.seq);

  // name, group, price ₹, cost ₹ (null = not known), low mark, how often it sells
  const LIST = [
    ['Masala Noodles 70 g', 'Snacks', 14, 11.6, 24, 10], ['Glucose Biscuits 80 g', 'Biscuits', 10, 8.4, 30, 10],
    ['Aloo Bhujia 50 g', 'Snacks', 20, 16, 20, 8], ['Salted Chips 45 g', 'Snacks', 20, 16.5, 20, 8],
    ['Milk 500 ml', 'Dairy', 28, 26.2, 15, 10], ['Curd Cup 200 g', 'Dairy', 25, 21.5, 10, 5],
    ['Mango Drink 200 ml', 'Drinks', 20, 16.8, 18, 6], ['Lemon Soda 250 ml', 'Drinks', 20, 16.2, 18, 5],
    ['Tea 250 g', 'Grocery', 120, 104, 8, 3], ['Toor Dal 1 kg', 'Grocery', 160, 146, 8, 3],
    ['Wheat Flour 5 kg', 'Grocery', 245, 226, 5, 2], ['Sugar 1 kg', 'Grocery', 46, 42.5, 10, 5],
    ['Mustard Oil 1 L', 'Grocery', 175, 163, 6, 3], ['Iodised Salt 1 kg', 'Grocery', 28, 24, 8, 3],
    ['Bath Soap 100 g', 'Home', 38, 32.5, 12, 4], ['Dish Bar 200 g', 'Home', 20, 16.4, 12, 4],
    ['Toothpaste 100 g', 'Home', 62, null, 8, 2], ['Bread 400 g', 'Dairy', 45, 39, 8, 5]
  ];
  const STOCK = [[41, 5, 14], [6, 4], [50, 4], [38, 3], [22, 0, 0, 3], [9, 0, 0, 6], [31, 5], [44, 7], [14, 10], [11, 6], [4, 3], [27, 14], [12, 8], [19, 18], [33, 22], [28, 20], [16, 16], [7, 0, 0, 2]];

  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  function seed(days = 215) {
    const t = today();
    LIST.forEach(([name, cat, price, cost, min, w], i) => {
      S.products.push({ id: 'p' + (i + 1), name, cat, price: price * 100, cost: cost == null ? null : Math.round(cost * 100), min, w, code: ean('20000000' + (1041 + i * 137)) });
      const [qty, mon, , dd] = STOCK[i], p = S.products[i];
      S.batches.push({ id: id('b'), pid: p.id, lot: 'L' + (240 + i * 7), mrp: p.price, price: p.price, cost: p.cost, exp: dd ? add(t, dd) : monthsOn(mon), qty, at: add(t, -9 - i) });
    });
    S.batches.push({ id: id('b'), pid: 'p1', lot: 'L611', mrp: 1500, price: 1500, cost: 1240, exp: monthsOn(8), qty: 30, at: add(t, -3) });
    S.batches.push({ id: id('b'), pid: 'p18', lot: 'L199', mrp: 4500, price: 4500, cost: 3900, exp: add(t, -1), qty: 3, at: add(t, -6) });
    S.people = [['Suresh (tea stall)', 124000], ['Meena aunty', 46500], ['Rakesh', 32000], ['Anita', 18000]].map(([name, due], i) => ({ id: 'u' + i, name, due, since: add(t, -4 - i * 6) }));
    const bag = S.products.flatMap(p => Array(p.w).fill(p));
    for (let n = days; n >= 1; n--) {
      const k = add(t, -n), r = rng(gap('2020-01-01', k) * 7919), wd = date(k).getDay();
      const count = Math.round((24 + r() * 12) * (wd === 0 ? 1.3 : wd === 6 ? 1.18 : 1) * (1 + (days - n) / days * .22));
      const mins = Array.from({ length: count }, () => Math.floor(450 + (r() < .55 ? 510 + r() * 240 : r() * 510))).sort((a, b) => a - b);
      S.bills.set(k, mins.map(m => {
        const got = new Map(), lines = 1 + Math.floor(r() * 3.6);
        for (let i = 0; i < lines; i++) { const p = bag[Math.floor(r() * bag.length)]; got.set(p, Math.min(3, (got.get(p) || 0) + 1 + (r() < .3))); }
        const x = r();
        return { id: id('s'), no: ++S.no, day: k, time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, by: r() < .3 ? 'Helper 01' : 'Owner', mode: x < .49 ? 'Cash' : x < .92 ? 'UPI' : 'Udhaar',
          lines: [...got].map(([p, qty]) => ({ pid: p.id, name: p.name, cat: p.cat, qty, price: p.price, cost: p.cost })) };
      }));
    }
    // one pair for the "same entry on two phones" check
    const y = S.bills.get(add(t, -1)), line = () => [{ pid: 'p1', name: 'Masala Noodles 70 g', cat: 'Snacks', qty: 2, price: 1400, cost: 1160 }];
    y.push({ id: id('s'), no: ++S.no, day: add(t, -1), time: '10:30', by: 'Owner', mode: 'Cash', lines: line(), pair: 1 }, { id: id('s'), no: ++S.no, day: add(t, -1), time: '10:31', by: 'Helper 01', mode: 'Cash', lines: line(), pair: 1 });
    y.sort((a, b) => a.time.localeCompare(b.time));
    S.no = 1000; for (const v of S.bills.values()) for (const b of v) b.no = ++S.no;
    tidy();
  }

  const worth = l => l.sum ?? l.qty * l.price, spent = l => l.costSum ?? l.qty * l.cost;
  const total = b => b.lines.reduce((s, l) => s + worth(l), 0);
  /** Everything the screens show, read from the ledger. */
  const fill = d => { Object.assign(S, d); memo.clear(); };
  const units = b => b.lines.reduce((s, l) => s + l.qty, 0);
  const bills = k => S.bills.get(k) || [];
  const live = k => bills(k).filter(b => !b.reversed);

  function day(k) {
    if (memo.has(k)) return memo.get(k);
    const o = { day: k, sales: 0, bills: 0, units: 0, cost: 0, known: 0, modes: { Cash: 0, UPI: 0, Udhaar: 0, 'Not recorded': 0 }, cats: {}, items: {} };
    for (const b of live(k)) {
      o.bills++; if (b.parts) for (const m in b.parts) o.modes[m] += b.parts[m]; else o.modes[b.mode] += total(b);
      for (const l of b.lines) {
        const v = worth(l); o.sales += v; o.units += l.qty;
        if (l.cost != null) { o.known += v; o.cost += spent(l); }
        o.cats[l.cat] = (o.cats[l.cat] || 0) + v;
        const it = o.items[l.pid] ||= { pid: l.pid, name: l.name, qty: 0, sales: 0 }; it.qty += l.qty; it.sales += v;
      }
    }
    // goods that came back count on the day they came back
    for (const r of S.back.get(k) || []) {
      for (const m in r.parts) o.modes[m] -= r.parts[m];
      for (const l of r.lines) {
        o.sales -= l.sum; o.units -= l.qty; o.returned = (o.returned || 0) + l.sum; if (l.cost != null) { o.known -= l.sum; if (l.restocked) o.cost -= l.costSum; }
        o.cats[l.cat] = (o.cats[l.cat] || 0) - l.sum; const it = o.items[l.pid] ||= { pid: l.pid, name: l.name, qty: 0, sales: 0 }; it.qty -= l.qty; it.sales -= l.sum;
      }
    }
    o.profit = o.known - o.cost; memo.set(k, o); return o;
  }
  function range(a, b) {
    const o = { from: a, to: b, sales: 0, bills: 0, units: 0, cost: 0, known: 0, profit: 0, modes: {}, cats: {}, items: {}, days: [] };
    for (let k = a; k <= b; k = add(k, 1)) {
      const d = day(k); o.days.push(d);
      for (const f of ['sales', 'bills', 'units', 'cost', 'known', 'profit']) o[f] += d[f];
      for (const f of ['modes', 'cats']) for (const n in d[f]) o[f][n] = (o[f][n] || 0) + d[f][n];
      for (const n in d.items) { const i = o.items[n] ||= { ...d.items[n], qty: 0, sales: 0 }; i.qty += d.items[n].qty; i.sales += d.items[n].sales; }
    }
    return o;
  }
  // the last day that counts: today once it has a sale, otherwise yesterday
  const lastDone = () => live(today()).length || S.back.get(today())?.length ? today() : add(today(), -1);
  const monday = k => add(k, -((date(k).getDay() + 6) % 7));
  function blocks(ym) { // 1-7, 8-14, 15-21, 22-28, 29-end
    const [y, m] = ym.split('-').map(Number), end = lastDay(y, m);
    return [[1, 7], [8, 14], [15, 21], [22, 28], [29, end]].filter(([a]) => a <= end).map(([a, b]) => ({ from: `${ym}-${pad(a)}`, to: `${ym}-${pad(b)}`, label: a === b ? `${a}` : `${a}–${b}` }));
  }

  // a month-only expiry stays good until that month ends
  const expDay = e => !e ? null : e.length === 7 ? `${e}-${pad(lastDay(+e.slice(0, 4), +e.slice(5)))}` : e;
  const expIn = e => e ? gap(today(), expDay(e)) : null;
  const product = p => S.products.find(x => x.id === p);
  const byCode = c => !c ? undefined : S.codes ? product(S.codes.get(String(c).padStart(14, '0'))) : S.products.find(x => x.code === c);
  const good = p => S.batches.filter(b => b.pid === p && b.qty > 0 && !(expIn(b.exp) < 0)).sort((a, b) => (expDay(a.exp) || '9999').localeCompare(expDay(b.exp) || '9999'));
  const left = (p, price) => good(p).filter(b => price == null || b.price === price).reduce((s, b) => s + b.qty, 0);
  const prices = p => [...new Set(good(p).map(b => b.price))].sort((a, b) => a - b);
  function stock() {
    return S.products.map(p => {
      const g = good(p.id), n = left(p.id), dated = g.filter(b => b.exp), soon = dated.filter(b => expIn(b.exp) <= 30);
      const old = S.batches.filter(b => b.pid === p.id && b.qty > 0 && expIn(b.exp) < 0), bad = old.reduce((s, b) => s + b.qty, 0);
      return { p, left: n, low: n <= p.min, soon: soon.reduce((s, b) => s + b.qty, 0), expired: bad, next: dated[0]?.exp || null, nextKind: dated[0]?.kind, badKind: old.some(b => b.kind !== 'best_before') ? 'expiry' : 'best_before', prices: prices(p.id), value: g.reduce((s, b) => s + b.qty * b.price, 0) };
    });
  }

  const now = () => { const t = india(); return { day: t.slice(0, 10), time: t.slice(11, 16) }; };
  function receive(r) { // {pid | name, code, cat} + qty, mrp, price, cost, exp, lot, via, key
    if (r.key && S.entries.some(e => e.key === r.key)) return null; // the same entry again changes nothing
    if (!(Number.isInteger(r.qty) && r.qty > 0) || !(r.price > 0)) throw Error('Quantity and price are needed');
    let p = r.pid ? product(r.pid) : byCode(r.code);
    if (!p) { p = { id: id('p'), name: r.name, cat: r.cat || 'Other', price: r.price, cost: r.cost ?? null, min: 5, w: 1, code: r.code || '' }; S.products.push(p); }
    const b = { id: id('b'), pid: p.id, lot: r.lot || '', mrp: r.mrp || r.price, price: r.price, cost: r.cost ?? null, exp: r.exp || null, qty: r.qty, at: today() };
    S.batches.push(b); const e = { ...now(), id: id('e'), ms: Date.now(), kind: 'Stock in', key: r.key, name: p.name, pid: p.id, batch: b.id, qty: r.qty, price: r.price, exp: b.exp, by: r.by || 'Owner', via: r.via || 'By hand' }; S.entries.unshift(e); tidy(); return e;
  }
  function sell(cart, mode, who, by = 'Owner') { // all lines are saved, or none
    if (!cart.length) throw Error('The bill is empty');
    for (const c of cart) if (left(c.pid, c.price) < c.qty) throw Error(`Only ${left(c.pid, c.price)} of ${product(c.pid).name} left`);
    const t = now(), lines = [];
    for (const c of cart) {
      let need = c.qty; const p = product(c.pid);
      for (const b of good(c.pid).filter(b => b.price === c.price)) {
        const n = Math.min(need, b.qty); if (!n) continue; b.qty -= n; need -= n;
        const same = lines.find(l => l.pid === c.pid && l.price === c.price && l.cost === b.cost);
        if (same) { same.qty += n; same.from.push([b.id, n]); } else lines.push({ pid: p.id, name: p.name, cat: p.cat, qty: n, price: c.price, cost: b.cost, from: [[b.id, n]] });
      }
    }
    const bill = { id: id('s'), no: ++S.no, ...t, ms: Date.now(), by, mode: mode || 'Not recorded', who, lines };
    if (mode === 'Udhaar') { const u = S.people.find(x => x.id === who); if (u) u.due += total(bill); }
    if (!S.bills.has(t.day)) S.bills.set(t.day, []); S.bills.get(t.day).push(bill); memo.clear(); tidy(); return bill;
  }
  function reverse(b) { // the first record stays, a linked reversal cancels it
    if (b.reversed) return false; b.reversed = now();
    for (const l of b.lines) for (const [bid, n] of l.from || [[(good(l.pid)[0] || {}).id, l.qty]]) { const x = S.batches.find(q => q.id === bid); if (x) x.qty += n; }
    if (b.mode === 'Udhaar' && b.who) { const u = S.people.find(x => x.id === b.who); if (u) u.due = Math.max(0, u.due - total(b)); }
    memo.clear(); return true;
  }
  /* the same entry from different phones: one stays, the others are removed by themselves. The record is kept, so it can be put back. */
  const atMs = x => x.ms ?? new Date(`${x.day}T${x.time}:00`).getTime();
  function tidy() {
    const from = add(today(), -1), sales = [...S.bills].filter(([k]) => k >= from).flatMap(([, v]) => v).filter(b => !b.reversed || b.sameAs), stockIn = S.entries.filter(e => e.day >= from && e.batch), all = new Map([...sales, ...stockIn].map(x => [x.id, x]));
    const found = Same.findSame([...sales.map(b => ({ id: b.id, kind: 'sale', device: b.by, at: atMs(b), mode: b.mode, kept: b.kept, lines: b.lines.map(l => ({ item: l.pid, qty: l.qty, price: l.price })) })), ...stockIn.map(e => ({ id: e.id, kind: 'stock', device: e.by, at: atMs(e), kept: e.kept, lines: [{ item: e.pid, qty: e.qty, price: e.price, exp: e.exp }] }))]), fresh = [];
    for (const f of found) {
      const x = all.get(f.remove), keep = all.get(f.keep); if (x.sameAs) continue; x.sameAs = f.keep;
      if (x.lines) reverse(x); else moveStock(x, -1);
      const row = { id: x.id, kind: x.lines ? 'sale' : 'stock', ...now(), day0: x.day, time0: x.time, from: x.by, kept: keep.by, keptTime: keep.time, no: x.no, keptNo: keep.no, what: x.lines ? x.lines.map(l => `${l.name} × ${l.qty}`).join(', ') : `${x.name} × ${x.qty}`, total: x.lines ? total(x) : null }; S.removed.unshift(row); fresh.push(row);
    }
    return fresh;
  }
  function moveStock(e, way) { let n = e.qty; const own = S.batches.find(b => b.id === e.batch); if (way > 0) { if (own) own.qty += n; return; } for (const b of [own, ...good(e.pid)]) { if (!b || !n) continue; const t = Math.min(n, b.qty); b.qty -= t; n -= t; } }
  function putBack(rid) { // it really was a second sale or a second carton
    const i = S.removed.findIndex(r => r.id === rid); if (i < 0) return false; const row = S.removed[i], x = row.kind === 'sale' ? [...S.bills.values()].flat().find(b => b.id === rid) : S.entries.find(e => e.id === rid);
    x.kept = true; delete x.sameAs; if (row.kind === 'stock') moveStock(x, 1); else { delete x.reversed; for (const l of x.lines) { let n = l.qty; for (const b of good(l.pid)) { const t = Math.min(n, b.qty); b.qty -= t; n -= t; } } if (x.mode === 'Udhaar' && x.who) { const u = S.people.find(p => p.id === x.who); if (u) u.due += total(x); } }
    S.removed.splice(i, 1); memo.clear(); return true;
  }

  // Excel rows ---------------------------------------------------------------
  const FIELDS = [['name', 'Product Name'], ['qty', 'Qty'], ['price', 'Price'], ['exp', 'Expiry Date']];
  /* Qty as shops really write it: 20, 20 pcs, 10 bags, 2 dozen, 10 x 1 kg. A size alone (5 kg, 500 ml) does not say how many. */
  const SIZE = '(?:kgs?|kilos?|kilograms?|g|gm|gms|gr|grams?|mg|ml|mls|cl|l|lt|ltrs?|lit|litres?|liters?)', COUNT = '(?:pcs?|pieces?|pkts?|packs?|packets?|units?|nos?|numbers?|bags?|bottles?|btls?|boxes|box|pouch(?:es)?|sachets?|strips?|bars?|cans?|tins?|jars?|tubes?|cartons?|cases?|crates?|bunch(?:es)?|loaves|loaf|rolls?|trays?|dozens?|doz|dz)';
  const Q1 = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${COUNT})?\\.?$`), Q2 = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${COUNT})\\b.*$`), Q3 = new RegExp(`^(\\d+)\\s*[x×*]\\s*(\\d+(?:\\.\\d+)?\\s*${SIZE})\\.?$`), Q4 = new RegExp(`^(\\d+(?:\\.\\d+)?\\s*${SIZE})\\.?\\s*[x×*]\\s*(\\d+)$`), Q5 = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${SIZE})\\.?$`);
  const tidySize = t => t.replace(/(\d)\s*([a-z])/, '$1 $2').replace(/ (kgs?|kilos?|kilograms?)$/, ' kg').replace(/ (gms?|gr|grams?)$/, ' g').replace(/ mls$/, ' ml').replace(/ (l|lt|ltrs?|lit|litres?|liters?)$/, ' L');
  function readQty(v) { // { n, size, loose }: n = how many, size = pack size, loose = the number when it is only a size in kg or litres
    const t = String(v ?? '').trim().toLowerCase().replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966).replace(/(\d),(?=\d)/g, '$1').replace(/\s+/g, ' '); let m;
    if ((m = t.match(Q3))) return { n: +m[1], size: tidySize(m[2]) }; if ((m = t.match(Q4))) return { n: +m[2], size: tidySize(m[1]) }; if ((m = t.match(Q1) || t.match(Q2))) return { n: +m[1] };
    if ((m = t.match(Q5))) { const size = tidySize(t.replace(/\.$/, '')); return { size, only: true, loose: / (kg|L)$/.test(size) ? +m[1] : null }; } return { n: NaN };
  }
  const LOOK = [['exp', /exp|best before|use by|valid/i], ['price', /^(?!.*(cost|buy|purchase|total|amount)).*(price|mrp|rate|₹)/i], ['qty', /^(?!\s*(sr|sl|s)\b).*(qty|quant|pcs|pieces|units?\b|\bnos?\b|stock|packets?)/i], ['name', /product|item|name|particular|desc/i]];
  function guess(head) { const m = {}, used = new Set(); const best = head.findIndex(h => /^\s*(total |stock |opening |available )?(qty|quantity)\b/i.test(String(h ?? ''))); if (best >= 0) { m.qty = best; used.add(best); } for (const [f, re] of LOOK) { if (f in m) continue; const i = head.findIndex((h, j) => !used.has(j) && re.test(String(h ?? '').trim())); m[f] = i; if (i >= 0) used.add(i); } return m; }
  function headRow(rows) { let best = 0, top = 0; rows.slice(0, 12).forEach((r, i) => { const n = Object.values(guess(r)).filter(x => x >= 0).length; if (n > top) { top = n; best = i; } }); return best; } // a shop name or date may stand above the headings
  const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  function readDate(v) { // day first, as printed in India. Returns 'YYYY-MM', 'YYYY-MM-DD', null (blank) or false (unclear)
    if (v == null || v === '') return null;
    if (typeof v === 'number') { if (v < 36526 || v > 73050) return false; const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return d.toISOString().slice(0, 10); }
    const s = String(v).trim(), yr = y => y.length === 2 ? '20' + y : y; let m, y, mo, d;
    if (m = s.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/)) [, y, mo, d] = m;
    else if (m = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/)) [, d, mo, y] = m;
    else if (m = s.match(/^(\d{1,2})[-/. ](\d{4}|\d{2})$/)) [, mo, y] = m;
    else if (m = s.match(/^(?:(\d{1,2})[-/. ])?([a-z]{3})[a-z]*[-/. ']*(\d{4}|\d{2})$/i)) { d = m[1]; mo = MON.indexOf(m[2].toLowerCase()) + 1; y = m[3]; }
    else return false;
    y = +yr(y); mo = +mo; if (mo < 1 || mo > 12 || y < 2000 || y > 2099) return false;
    if (d == null) return `${y}-${pad(mo)}`;
    return +d >= 1 && +d <= lastDay(y, mo) ? `${y}-${pad(mo)}-${pad(d)}` : false;
  }
  const money = v => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[₹,\s]|rs\.?/gi, '')); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : false; };
  const plainName = t => String(t).toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();
  const sizesIn = (rows, map) => rows.map(r => readQty(r[map.qty])).filter(q => q.only); // rows where Qty holds a size and not a number of packs
  /* mode: what a size alone in Qty means. 'pack' = the size of one pack, 'loose' = that many kg or litres in stock. edit: values typed on the screen, by row number */
  function check(rows, map, first = 2, mode = '', edit = {}) {
    const seen = new Set(), from = add(today(), -1), had = new Set(S.entries.filter(e => e.day >= from && !e.sameAs).map(e => [e.pid, e.qty, e.price, e.exp].join('|')));
    return rows.map((r, i) => {
      const row = i + first, mine = edit[row] || {}, cell = f => map[f] >= 0 ? r[map[f]] : null, g = f => mine[f] ?? cell(f), why = [], ask = {};
      const was = readQty(cell('qty')), now = readQty(g('qty')), raw = String(g('qty') ?? '').trim(); let qty = now.only ? mode === 'loose' && now.loose != null ? now.loose : NaN : now.n;
      let typed = String(cell('name') ?? '').trim().replace(/\s+/g, ' '); const blank = !plainName(typed), size = was.size && !(was.only && mode !== 'pack') ? was.size : '', full = size && !plainName(typed).replace(/ /g, '').includes(size.toLowerCase().replace(/ /g, '')) ? `${typed} ${size}` : typed;
      const find = t => S.products.find(p => plainName(p.name) === plainName(t)), known = find(full) || find(typed); if (blank) why.push('No product name');
      if (!Number.isInteger(qty) || qty < 1) { ask.qty = 1; why.push(raw === '' ? 'Qty is missing' : now.only ? mode ? `How many packs of ${now.size}?` : `Qty "${raw}" is a size` : Number.isFinite(qty) ? `Qty "${raw}" must be a whole number, 1 or more` : `Qty "${raw}" is not a number`); qty = NaN; }
      const price = money(g('price')); if (price === false) { ask.price = 1; why.push(`Price "${g('price')}" is not a number`); } else if (!price) { ask.price = 1; why.push('Price is missing'); }
      const exp = readDate(g('exp')); if (exp === false) { ask.exp = 1; why.push(`Date "${g('exp')}" is unclear`); } else if (exp && expIn(exp) < 0) { ask.exp = 1; why.push('This date has passed'); }
      const k = [plainName(full), qty, price, exp].join('|'), again = seen.has(k), old = known && had.has([known.id, qty, price, exp || null].join('|')); if (!why.length) seen.add(k);
      return { row, name: known ? known.name : full, pid: known?.id, qty, price, mrp: price, cost: null, exp: exp || null, raw, ask, isNew: !known, state: why.length ? 'fix' : again || old ? 'dup' : 'ok', why: why.join('. ') || (again ? 'Same row twice in this file' : old ? 'Already added to stock' : '') };
    }).filter(r => r.name || r.raw || r.price);
  }
  return { S, fill, seed, key, date, add, gap, pad, today, lastDay, monthsOn, validCode, total, units, bills, live, day, range, lastDone, monday, blocks, expDay, expIn, product, byCode, good, left, prices, stock, now, receive, sell, reverse, tidy, putBack, FIELDS, guess, headRow, readQty, sizesIn, readDate, money, check };
})();
if (typeof module !== 'undefined') module.exports = Shop;
