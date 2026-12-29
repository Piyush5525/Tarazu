/* node --test tests/screen.test.mjs   What the screens show, against what Tara and the reports count. Needs the Tarazu folder like ledger.test.mjs. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { Ledger } from '../frontend/ledger/ledger.mjs';
import { MemoryStore } from '../frontend/ledger/store.mjs';
import { shopReadAdapter } from '../frontend/ledger/adapter.mjs';
import { toScreen } from '../frontend/ledger/screen.mjs';
import * as linkRules from '../../.lab/v2.mjs';
import { ShopReader } from '../../backend/shop/contract.js';
import { figures } from '../../backend/shop/figures.js';
import { period } from '../../backend/shop/time.js';
const Shop = createRequire(import.meta.url)('../frontend/shop.js'), DAY = 864e5, T0 = Date.parse('2026-12-20T10:00:00+05:30'), dayKey = at => new Date(at + 19800000).toISOString().slice(0, 10), code = c => e => e.code === c;
async function shop(role = 'owner') {
  const t = { now: T0, person: { id: 'p', role } }; let k = 0; t.l = new Ledger({ shopId: 's', store: new MemoryStore(), session: async () => t.person, clock: () => t.now, device: { id: 'd', name: 'd' }, newId: () => 'n' + ++k, linkRules });
  t.person.role = 'owner'; await t.l.begin({ name: 'Test shop', practice: true }); t.person.role = role;
  t.show = costs => t.l.look((s, entries) => { const x = toScreen(s, entries, { costs, mappingView: linkRules.mappingView }); Shop.fill(x); return x; });
  t.fig = async name => { const r = await new ShopReader(shopReadAdapter(t.l)).open('s'); assert.ok(r.ok, JSON.stringify(r)); return figures(r.view, period(name, t.now, { zone: 'Asia/Kolkata', dayStartMinutes: 0 })); };
  return t;
}
const tea = { name: 'Test tea', category: 'Tea', unit: 'pc', lowStock: 5 }, key = '08901234567890';

test('150 random shops over two days: the screens show the same sales, bills, profit, stock and udhaar as the reports', async () => {
  let seed = 11; const r = n => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return (seed >> 8) % n; }; let returns = 0, cancels = 0;
  for (let g = 0; g < 150; g++) {
    const t = await shop(), sales = [], pids = []; for (const name of ['One', 'Two']) pids.push((await t.l.saveProduct({ name, unit: 'pc' })).id);
    for (let i = 0; i < 16; i++) {
      t.now += i === 8 ? DAY : 60000; const k = r(6), p = pids[r(2)], x = sales.length ? sales[r(sales.length)] : null, have = (await t.l.snapshot()).stock.find(s => s.productId === p).onHand;
      if (k < 2 || !have) await t.l.receive({ productId: p, qty: 1 + r(9), costPaise: r(4) ? r(1000) : null, pricePaise: 100 + r(900) });
      else if (k < 4) { const qty = 1 + r(have), amount = r(5000), credit = r(2) ? r(amount + 1) : 0, s = await t.l.sell({ lines: [{ productId: p, qty, amountPaise: amount }], payments: amount - credit ? [{ way: r(2) ? 'cash' : 'upi', paise: amount - credit }] : [], creditPaise: credit, ...(credit && { newCustomer: 'Test ' + i }) }); sales.push({ id: s.id, p, qty, amount, credit }); }
      else if (x && !x.done) { x.done = 1; if (k === 4) { cancels++; await t.l.cancel({ targetId: x.id }); } else { returns++; await t.l.giveBack({ saleId: x.id, lines: [{ productId: x.p, qty: x.qty, restocked: !!r(2) }], refunds: x.amount - x.credit ? [{ way: 'cash', paise: x.amount - x.credit }] : [], creditCutPaise: x.credit }); } }
    }
    const s = await t.l.snapshot(); await t.show(true);
    for (const [name, k] of [['today', dayKey(t.now)], ['yesterday', dayKey(t.now - DAY)]]) { const f = await t.fig(name), d = Shop.day(k); assert.equal(d.sales, f.netPaise, `${g} ${name} sales`); assert.equal(d.bills, f.bills, `${g} ${name} bills`); assert.ok(Math.abs(d.profit - f.profit.grossProfitPaise) < 1e-6, `${g} ${name} profit ${d.profit} ${f.profit.grossProfitPaise}`); }
    for (const x of s.stock) assert.equal(Shop.left(x.productId), x.onHand); for (const d of s.dues) assert.equal(Shop.S.people.find(u => u.id === d.customerId).due, d.paise);
  }
  assert.ok(returns > 50 && cancels > 50, `${returns} ${cancels}`);
});
test('an Excel sheet is saved whole or not at all, and only once', async () => {
  const t = await shop(), rows = [{ product: tea, qty: 2, pricePaise: 100 }, { product: { ...tea, name: 'TEST TEA' }, qty: 3, pricePaise: 100 }, { product: { ...tea, name: 'Test salt' }, qty: 4, pricePaise: 50 }];
  await assert.rejects(t.l.receiveAll({ id: 'xl:a', rows: [...rows, { product: { ...tea, name: 'Old' }, qty: 1, date: { kind: 'expiry', exact: 'day', value: '2026-12-01' } }] }), code('DATE_HAS_PASSED')); assert.equal((await t.l.snapshot()).products.length, 0);
  await t.l.receiveAll({ id: 'xl:b', rows }); assert.ok((await t.l.receiveAll({ id: 'xl:b', rows })).repeated); await t.show(true);
  assert.deepEqual(Shop.stock().map(x => [x.p.name, x.left]).sort(), [['Test salt', 4], ['Test tea', 5]]); assert.deepEqual(Shop.S.imports.map(x => x.print), ['b']);
});
test('a barcode belongs to one product, and is kept as not yet confirmed', async () => {
  const t = await shop('helper'), barcode = { key: 'gtin:' + key, rawBarcode: '8901234567890' }; await t.l.receiveAll({ id: 'a', rows: [{ product: tea, qty: 1, barcode }] }); await t.show(false);
  assert.equal(Shop.byCode('8901234567890')?.name, 'Test tea'); await assert.rejects(t.l.receiveAll({ id: 'b', rows: [{ product: { ...tea, name: 'Other' }, qty: 1, barcode }] }), code('BARCODE_TAKEN'));
  const links = await t.l.look(s => s.links); assert.equal(links.length, 1); assert.equal(links[0].verificationStatus, 'unverified'); assert.equal(links[0].confirmedBy, null);
});
test('a new udhaar customer is written down with the bill, or not at all', async () => {
  const t = await shop(), p = (await t.l.saveProduct({ name: 'One', unit: 'pc' })).id; await t.l.receive({ productId: p, qty: 1 }); const sell = qty => t.l.sell({ id: 'bill' + qty, lines: [{ productId: p, qty, amountPaise: 500 }], payments: [], creditPaise: 500, newCustomer: 'Test customer' });
  await assert.rejects(sell(2), code('NOT_ENOUGH_STOCK')); assert.equal((await t.l.snapshot()).dues.length, 0); await sell(1); await sell(1); const x = await t.show(true); assert.deepEqual(x.people.map(u => [u.name, u.due, u.since]), [['Test customer', 500, '2026-12-20']]);
});
test('no cost in anything a helper\'s screens are given', async () => {
  const t = await shop('helper'), p = (await t.l.saveProduct({ name: 'One', unit: 'pc' })).id; await t.l.receive({ productId: p, qty: 3, costPaise: 77777, pricePaise: 100 }); const b = await t.l.sell({ lines: [{ productId: p, qty: 2, amountPaise: 200 }] }); await t.l.giveBack({ saleId: b.id, lines: [{ productId: p, qty: 1, restocked: true }], refunds: [{ way: 'cash', paise: 100 }] });
  const all = x => JSON.stringify(x, (k, v) => v instanceof Map ? [...v] : v), costs = x => [...x.batches, ...[...x.bills.values(), ...x.back.values()].flat().flatMap(e => e.lines)].flatMap(l => [l.cost, l.costSum]).filter(c => c != null);
  const mine = await t.show(false), owner = await t.show(true); assert.deepEqual(costs(mine), []); assert.ok(!/77777|51851|25925/.test(all(mine))); assert.ok(costs(owner).length > 3); assert.equal(mine.costs, false);
});
test('a best before date is not shown as an expiry date, and a missing one stays missing', async () => {
  const t = await shop(); await t.l.receiveAll({ id: 'a', rows: [{ product: tea, qty: 1, date: { kind: 'best_before', exact: 'month', value: '2027-03' } }, { product: { ...tea, name: 'B' }, qty: 1, noDateOnPack: true }, { product: { ...tea, name: 'C' }, qty: 1 }] });
  const x = await t.show(true); assert.deepEqual(x.batches.map(b => [b.exp, b.kind, b.none]).sort(), [[null, null, false], [null, null, true], ['2027-03', 'best_before', false]].sort());
});
