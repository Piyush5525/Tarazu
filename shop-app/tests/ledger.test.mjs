/* node --test tests/ledger.test.mjs   (needs the Tarazu folder next to frontend/, with its npm run baseline done once) */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Ledger } from '../frontend/ledger/ledger.mjs';
import { MemoryStore } from '../frontend/ledger/store.mjs';
import { shopReadAdapter } from '../frontend/ledger/adapter.mjs';
import { fill } from './adapter-check.mjs';
import * as linkRules from '../../.lab/v2.mjs';
import { ScanSession } from '../../.lab/v2.mjs';
import { ShopReader, validateSnapshot } from '../../backend/shop/contract.js';
import { figures, stockOf } from '../../backend/shop/figures.js';
import { checkedSnapshot, CHECKED_NOW } from '../../backend/shop/checked-shop.js';
import { period } from '../../backend/shop/time.js';

const T0 = Date.parse('2026-12-20T10:00:00+05:30'), DAY = 864e5, code = c => e => e.code === c;
async function shop({ store = new MemoryStore(), device = 'd1', begin = true, role = 'owner' } = {}) {
  const t = { now: T0, person: { id: 'p-' + device, role }, store }; let k = 0;
  t.l = new Ledger({ shopId: 's', store, session: async () => t.person, clock: () => t.now, device: { id: device, name: device }, newId: () => device + '-' + ++k, linkRules });
  if (begin) { await t.l.begin({ name: 'Test shop', practice: true }); t.p = (await t.l.saveProduct({ name: 'Tea 250 g', unit: 'pc' })).id; t.c = (await t.l.addCustomer({ name: 'Test customer' })).id; }
  t.batch = async id => (await t.l.snapshot()).batches.find(b => b.id === id); t.due = async () => (await t.l.snapshot()).dues[0].paise; t.stock = async () => (await t.l.snapshot()).stock[0].onHand;
  t.fig = async name => { const r = await new ShopReader(shopReadAdapter(t.l)).open('s'); assert.ok(r.ok, JSON.stringify(r)); return figures(r.view, period(name, t.now, { zone: 'Asia/Kolkata', dayStartMinutes: 0 })); };
  return t;
}

test('the ledger works out the same costs, stock and dues as the fictional shop has on paper', async () => {
  const fixture = checkedSnapshot(), t = await fill({ fixture }); t.at(CHECKED_NOW); const s = await t.ledger.snapshot();
  assert.deepEqual(validateSnapshot(s), []);
  for (const f of fixture.facts) { const got = s.facts.find(x => x.id === t.entry[f.id]); assert.equal(got.at, f.at); if (f.lines) assert.deepEqual(got.lines.map(l => l.costPaise), f.lines.map(l => l.costPaise), f.id); else assert.equal(got.costPaise, f.costPaise, f.id); }
  for (const b of fixture.batches) assert.deepEqual([s.batches.find(x => x.id === t.batch[b.id]).qty, s.batches.find(x => x.id === t.batch[b.id]).costPaise], [b.qty, b.costPaise], b.id);
  assert.equal(s.batches.length, fixture.batches.length);
});

test('sold earliest date first, each part at its own batch cost, never past its date', async () => {
  const t = await shop();
  const late = (await t.l.receive({ productId: t.p, qty: 5, costPaise: 500, date: { kind: 'best_before', exact: 'month', value: '2027-03' } })).id, soon = (await t.l.receive({ productId: t.p, qty: 3, costPaise: 100, date: { kind: 'expiry', exact: 'day', value: '2026-12-22' } })).id, blank = (await t.l.receive({ productId: t.p, qty: 2 })).id;
  const b = await t.l.sell({ lines: [{ productId: t.p, qty: 4, amountPaise: 1001, discountPaise: 1 }], payments: [{ way: 'cash', paise: 400 }, { way: 'upi', paise: 600 }] });
  const f = (await t.l.snapshot()).facts.find(x => x.id === b.id);
  assert.deepEqual(f.lines.map(l => [l.qty, l.costPaise]), [[3, 100], [1, 100]]); assert.equal(f.lines.reduce((s, l) => s + l.amountPaise - l.discountPaise, 0), 1000);
  assert.equal((await t.batch(late)).qty, 4); assert.equal(await t.batch(soon), undefined);
  await t.l.sell({ lines: [{ productId: t.p, qty: 5, amountPaise: 1250 }] });
  assert.equal((await t.batch(blank)).qty, 1); assert.equal((await t.batch(blank)).costPaise, null); // unknown stays unknown
  const g = await t.fig('today'); assert.equal(g.profit.unknownNetPaise, 250); assert.equal(g.unknownWay.receivedPaise, 1250);
  t.now = Date.parse('2027-04-01T00:00:01+05:30'); await t.l.receive({ productId: t.p, qty: 1, date: { kind: 'expiry', exact: 'day', value: '2027-04-01' } }); t.now += DAY;
  await assert.rejects(t.l.sell({ lines: [{ productId: t.p, qty: 2, amountPaise: 1 }] }), e => e.code === 'NOT_ENOUGH_STOCK' && e.detail.available === 1);
  await assert.rejects(t.l.receive({ productId: t.p, qty: 1, date: { kind: 'expiry', exact: 'day', value: '2027-04-01' } }), code('DATE_HAS_PASSED'));
});

test('best before and expiry stay apart, and an unread date is not "no date"', async () => {
  const t = await shop(), ids = []; for (const x of [{ date: { kind: 'expiry', exact: 'day', value: '2027-01-05' } }, { date: { kind: 'best_before', exact: 'day', value: '2027-01-05' } }, {}, { noDateOnPack: true }]) ids.push((await t.l.receive({ productId: t.p, qty: 1, ...x })).id);
  const b = []; for (const i of ids) b.push(await t.batch(i)); assert.deepEqual(b.map(x => [x.date?.kind ?? null, x.noDateOnPack]), [['expiry', false], ['best_before', false], [null, false], [null, true]]);
  await assert.rejects(t.l.receive({ productId: t.p, qty: 1, date: { kind: 'unknown', exact: 'day', value: '2027-01-05' } }), code('BAD_ENTRY'));
});

test('a double tap or a retry saves once; two equal sales are two', async () => {
  const t = await shop(); await t.l.receive({ productId: t.p, qty: 10 }); const bill = { lines: [{ productId: t.p, qty: 1, amountPaise: 100 }], payments: [{ way: 'cash', paise: 100 }] };
  const r = await Promise.all([1, 2, 3].map(() => t.l.sell({ id: 'x', ...bill }))); assert.deepEqual(r.map(x => x.repeated), [false, true, true]); assert.equal(await t.stock(), 9);
  await t.l.sell(bill); await t.l.sell(bill); assert.equal(await t.stock(), 7);
  await assert.rejects(t.l.sell({ id: 'x', ...bill, payments: [{ way: 'upi', paise: 100 }] }), code('ID_REUSED')); assert.equal(await t.stock(), 7);
});

test('a refused or failed save changes nothing', async () => {
  const t = await shop(); await t.l.receive({ productId: t.p, qty: 2 }); const n = (await t.l.entries()).length;
  for (const [x, c] of [[{ lines: [] }, 'EMPTY_BILL'], [{ lines: [{ productId: t.p, qty: 3, amountPaise: 3 }] }, 'NOT_ENOUGH_STOCK'], [{ lines: [{ productId: t.p, qty: 1, amountPaise: 3 }, { productId: t.p, qty: 2, amountPaise: 3 }] }, 'NOT_ENOUGH_STOCK'], [{ lines: [{ productId: t.p, qty: 1, amountPaise: 100 }], payments: [{ way: 'cash', paise: 90 }] }, 'PAYMENT_DOES_NOT_MATCH'], [{ lines: [{ productId: t.p, qty: 1, amountPaise: 100 }], creditPaise: 100 }, 'WHO_OWES'], [{ lines: [{ productId: 'nothing', qty: 1, amountPaise: 1 }] }, 'UNKNOWN_PRODUCT'], [{ lines: [{ productId: t.p, qty: 1.5, amountPaise: 1 }] }, 'BAD_ENTRY'], [{ lines: [{ productId: t.p, qty: 1, amountPaise: 1 }], creditPaise: 1, customerId: 'nobody' }, 'NOT_FOUND']]) await assert.rejects(t.l.sell(x), code(c), c);
  const real = t.store.append; t.store.append = async () => { throw Object.assign(Error(), { code: 'STORAGE_FAILED' }); }; const sale = { id: 'again', lines: [{ productId: t.p, qty: 1, amountPaise: 1 }] };
  await assert.rejects(t.l.sell(sale), code('STORAGE_FAILED')); t.store.append = real; assert.equal((await t.l.entries()).length, n); assert.equal(await t.stock(), 2);
  assert.equal((await t.l.sell(sale)).repeated, false); assert.equal(await t.stock(), 1);
});

test('returns: part of a bill, on the day the goods came back, cost and discount shared out exactly', async () => {
  const t = await shop(); await t.l.receive({ productId: t.p, qty: 10, costPaise: 1000 });
  const s = await t.l.sell({ lines: [{ productId: t.p, qty: 3, amountPaise: 1000, discountPaise: 0 }], payments: [{ way: 'cash', paise: 1000 }] }); t.now += DAY;
  const back = (qty, restocked, paise) => t.l.giveBack({ saleId: s.id, lines: [{ productId: t.p, qty, restocked }], refunds: [{ way: 'upi', paise }] });
  await assert.rejects(back(1, true, 300), e => e.code === 'REFUND_DOES_NOT_MATCH' && e.detail.goodsPaise === 333);
  await back(1, true, 333); await back(1, false, 334); assert.equal(await t.stock(), 8);
  await assert.rejects(back(2, true, 1), code('MORE_THAN_SOLD')); await back(1, true, 333); await assert.rejects(back(1, true, 1), code('MORE_THAN_SOLD'));
  const y = await t.fig('yesterday'), d = await t.fig('today'); assert.deepEqual([y.netPaise, d.netPaise, d.upi.refundedPaise], [1000, -1000, 1000]);
  assert.equal(await t.stock(), 9); assert.equal((await t.l.snapshot()).batches[0].costPaise, 900); // the spoilt one's cost is gone
});

test('returns: the same goods at two prices must be told apart', async () => {
  const t = await shop(); await t.l.receive({ productId: t.p, qty: 5, pricePaise: 100 }); await t.l.receive({ productId: t.p, qty: 5, pricePaise: 120 });
  const s = await t.l.sell({ lines: [{ productId: t.p, qty: 2, amountPaise: 200, pricePaise: 100 }, { productId: t.p, qty: 2, amountPaise: 240, pricePaise: 120 }], payments: [{ way: 'cash', paise: 440 }] });
  await assert.rejects(t.l.giveBack({ saleId: s.id, lines: [{ productId: t.p, qty: 1, restocked: true }], refunds: [{ way: 'cash', paise: 100 }] }), code('SAY_WHICH_LINE'));
  await t.l.giveBack({ saleId: s.id, lines: [{ productId: t.p, qty: 1, restocked: true, row: 1 }], refunds: [{ way: 'cash', paise: 120 }] });
  await assert.rejects(t.l.sell({ lines: [{ productId: t.p, qty: 4, amountPaise: 400, pricePaise: 100 }] }), code('NOT_ENOUGH_STOCK'));
});

test('udhaar: sold, paid, then cancelled: the shop owes the customer ₹30 (the preview app forgets it)', async () => {
  const t = await shop(); await t.l.receive({ productId: t.p, qty: 5 });
  const s = await t.l.sell({ lines: [{ productId: t.p, qty: 3, amountPaise: 3000 }], creditPaise: 3000, customerId: t.c, payments: [] }); assert.equal(await t.due(), 3000);
  await assert.rejects(t.l.repay({ customerId: t.c, paise: 3001, way: 'cash' }), code('MORE_THAN_DUE')); await t.l.repay({ customerId: t.c, paise: 3000, way: 'cash' }); assert.equal(await t.due(), 0);
  await assert.rejects(t.l.repay({ customerId: t.c, paise: 3000, way: 'cash' }), code('MORE_THAN_DUE')); // "Got paid" pressed again
  await t.l.cancel({ targetId: s.id }); assert.deepEqual([await t.due(), await t.stock()], [-3000, 5]); await assert.rejects(t.l.cancel({ targetId: s.id }), code('ALREADY_CANCELLED'));
});

test('udhaar: no money back for goods that were never paid for', async () => {
  const t = await shop(); await t.l.receive({ productId: t.p, qty: 5 }); const line = [{ productId: t.p, qty: 1, restocked: true }];
  const s = await t.l.sell({ lines: [{ productId: t.p, qty: 2, amountPaise: 200 }], payments: [], creditPaise: 200, customerId: t.c });
  await assert.rejects(t.l.giveBack({ saleId: s.id, lines: line, refunds: [{ way: 'cash', paise: 100 }] }), code('REFUND_TOO_HIGH'));
  await t.l.giveBack({ saleId: s.id, lines: line, creditCutPaise: 100 }); assert.equal(await t.due(), 100);
  await t.l.repay({ customerId: t.c, paise: 100, way: 'upi' }); await t.l.giveBack({ saleId: s.id, lines: line, refunds: [{ way: 'cash', paise: 100 }] }); assert.equal(await t.due(), 0);
});

test('write-offs, counts and a stock-in that is already used', async () => {
  const t = await shop(), b = (await t.l.receive({ productId: t.p, qty: 10, costPaise: 1000 })).id; await t.l.sell({ lines: [{ productId: t.p, qty: 2, amountPaise: 400 }] });
  await assert.rejects(t.l.cancel({ targetId: b }), code('GOODS_ALREADY_GONE')); await assert.rejects(t.l.writeOff({ batchId: b, qty: 9, why: 'damaged' }), code('NOT_ENOUGH_STOCK')); await t.l.writeOff({ batchId: b, qty: 1, why: 'damaged' });
  await t.l.doubt({ productId: t.p }); assert.equal(await t.stock(), null); // not known, not 0
  await assert.rejects(t.l.count({ productId: t.p, batches: [] }), code('COUNT_ALL_BATCHES')); const c = await t.l.count({ productId: t.p, batches: [{ batchId: b, qty: 5 }] });
  assert.equal(await t.stock(), 5); assert.equal((await t.batch(b)).costPaise, 500); await t.l.cancel({ targetId: c.id }); assert.equal((await t.batch(b)).qty, 7); assert.equal((await t.batch(b)).costPaise, 700); await t.l.count({ productId: t.p, batches: [{ batchId: b, qty: 8 }] }); assert.equal((await t.batch(b)).costPaise, 800);
  assert.equal((await t.fig('today')).netPaise, 400); const fresh = (await t.l.saveProduct({ name: 'Never stocked', unit: 'pc' })).id; assert.equal((await t.l.snapshot()).stock.find(x => x.productId === fresh).onHand, null);
});

test('delivery days and carton size are not known until the owner types them', async () => {
  const t = await shop(), p = async () => (({ leadDays, caseSize, name }) => [leadDays, caseSize, name])((await t.l.snapshot()).products[0]); assert.deepEqual(await p(), [null, null, 'Tea 250 g']);
  await t.l.saveProduct({ productId: t.p, leadDays: 2, caseSize: 24 }); assert.deepEqual(await p(), [2, 24, 'Tea 250 g']); await t.l.saveProduct({ productId: t.p, leadDays: null }); assert.deepEqual(await p(), [null, 24, 'Tea 250 g']);
  await assert.rejects(t.l.saveProduct({ productId: t.p, caseSize: 0 }), code('BAD_ENTRY')); await assert.rejects(t.l.saveProduct({ productId: t.p, colour: 'red' }), code('BAD_ENTRY'));
});

test('the day ends at midnight in India', async () => {
  const t = await shop(); await t.l.receive({ productId: t.p, qty: 5 }); t.now = Date.parse('2026-12-20T23:59:59+05:30'); await t.l.sell({ lines: [{ productId: t.p, qty: 1, amountPaise: 100 }] }); t.now += 1000; await t.l.sell({ lines: [{ productId: t.p, qty: 1, amountPaise: 250 }] });
  assert.deepEqual([(await t.fig('yesterday')).netPaise, (await t.fig('today')).netPaise], [100, 250]);
});

test('nobody signed in: nothing can be read or written. A helper cannot do what is the owner\'s', async () => {
  const t = await shop(); await t.l.receive({ productId: t.p, qty: 5, costPaise: 500 }); const a = shopReadAdapter(t.l);
  t.person = { id: 'h', role: 'helper' }; const s = await t.l.sell({ lines: [{ productId: t.p, qty: 1, amountPaise: 200 }] }); assert.doesNotMatch(JSON.stringify(s), /cost/i);
  for (const f of [() => t.l.cancel({ targetId: s.id }), () => t.l.addDue({ customerId: t.c, paise: 1 }), () => t.l.markGap({ from: '2026-12-01', to: '2026-12-01' }), () => t.l.entries()]) await assert.rejects(f(), code('NOT_ALLOWED'));
  for (const p of [null, {}, { id: 'x', role: 'admin' }, { id: '', role: 'owner' }]) { t.person = p; assert.equal(await a.viewer('s'), null); await assert.rejects(a.read('s'), code('NOT_SIGNED_IN')); await assert.rejects(t.l.sell({ lines: [{ productId: t.p, qty: 1, amountPaise: 1 }] }), code('NOT_SIGNED_IN')); await assert.rejects(t.l.linkStore().eventsFor('s', 'x'), code('NOT_SIGNED_IN')); }
  t.person = { id: 'o', role: 'owner' }; assert.equal(await a.viewer('other'), null); await assert.rejects(a.read('other'), code('OTHER_SHOP')); assert.ok(Object.isFrozen(a)); assert.deepEqual(Object.keys(a), ['viewer', 'read']);
  const r = await a.read('s'); r.facts.length = 0; r.products[0].name = 'changed'; assert.equal((await a.read('s')).products[0].name, 'Tea 250 g'); // what was read is a copy
});

test('two windows on one shop: the last packets are sold once', async () => {
  const a = await shop(); await a.l.receive({ productId: a.p, qty: 5 }); const b = await shop({ store: a.store, begin: false });
  let n = 0; const r = await Promise.allSettled(Array.from({ length: 14 }, (_, i) => (i % 2 ? a : b).l.sell({ id: 'sale-' + ++n, lines: [{ productId: a.p, qty: 1, amountPaise: 100 }] })));
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 5); assert.ok(r.filter(x => x.status === 'rejected').every(x => x.reason.code === 'NOT_ENOUGH_STOCK')); assert.deepEqual([await a.stock(), await b.stock()], [0, 0]);
});

const phones = async () => { const a = await shop(); await a.l.receive({ productId: a.p, qty: 1, costPaise: 50 }); const b = await shop({ device: 'd2', begin: false }); await b.l.merge(await a.l.entries()); return [a, b]; };
const swap = async (a, b) => { const x = await a.l.entries(), y = await b.l.entries(); return [await a.l.merge(y), await b.l.merge(x)]; };
test('two phones offline: both keep every entry, end up equal, and the oversold count is "not known"', async () => {
  const [a, b] = await phones(), sell = t => t.l.sell({ lines: [{ productId: a.p, qty: 1, amountPaise: 100 }] }); await sell(a); b.now += 60000; await sell(b); await swap(a, b); assert.equal((await a.fig('today')).netPaise, 100); a.now = b.now; // a sale from a clock that runs ahead waits until its time
  assert.equal(await a.stock(), null); const [x, y] = [await a.l.snapshot(), await b.l.snapshot()]; for (const k of ['facts', 'batches', 'stock', 'dues', 'products']) assert.deepEqual(x[k], y[k], k); assert.equal((await a.fig('today')).netPaise, 200);
  assert.deepEqual(await swap(a, b).then(r => r.map(o => [o.added, o.refused.length])), [[0, 0], [0, 0]]);
});
test('entries of another phone: bad, foreign, forged or early ones are named and left out', async () => {
  const [a, b] = await phones(), all = await a.l.entries(), sold = await b.l.sell({ lines: [{ productId: a.p, qty: 1, amountPaise: 100 }] }), sale = (await b.l.entries()).at(-1), c = await shop({ device: 'd3', begin: false });
  assert.deepEqual((await a.l.merge([null, { ...sale, shopId: 'other' }, { ...sale, creditPaise: 5 }, { ...all[1], at: 5 }, { ...sale, id: 'z', type: 'CANCEL', targetId: all[3].id, by: { id: 'h', role: 'helper' } }])).refused.map(x => x.code), ['UNKNOWN_ENTRY', 'OTHER_SHOP', 'BAD_ENTRY', 'ID_REUSED', 'NOT_ALLOWED']);
  assert.deepEqual((await c.l.merge([all[0], sale])).refused, [{ id: sold.id, code: 'WAITS_FOR_ANOTHER_ENTRY' }]); assert.equal((await c.l.merge([...all, sale].reverse())).refused.length, 0); assert.deepEqual((await c.l.snapshot()).facts, (await b.l.snapshot()).facts);
});

const KEY = 'gtin:00000090162602', link = (id, productId, parents = [], more = {}) => ({ shopId: 's', eventId: id, type: 'LINK', key: KEY, productId, product: { name: 'x' }, verificationStatus: 'confirmed', parents, createdAt: '', ...more });
test('barcode links: only the owner replaces or removes one; a helper may make the first', async () => {
  const t = await shop(), q = (await t.l.saveProduct({ name: 'Coffee', unit: 'pc' })).id, s = t.l.linkStore(); t.person = { id: 'h', role: 'helper' };
  assert.equal(await s.append(link('1', t.p)), 'add'); assert.equal(await s.append(link('1', t.p)), 'duplicate'); await assert.rejects(s.append(link('1', q)), code('EVENT_ID_REUSED'));
  await assert.rejects(s.append(link('2', q, ['1'])), code('NOT_ALLOWED')); await assert.rejects(s.append(link('3', q, ['1'], { type: 'UNLINK' })), code('NOT_ALLOWED')); await assert.rejects(s.append(link('4', q)), code('MAPPING_CHANGED'));
  t.person = { id: 'o', role: 'owner' }; assert.equal(await s.append(link('5', q, ['1']), { expectHeads: ['1'] }), 'add'); assert.equal(linkRules.mappingView(await s.eventsFor('s', KEY)).link.productId, q); assert.equal((await s.eventsFor('s', KEY)).length, 2);
});
test('barcode links: two phones that disagree keep both, until the owner settles it', async () => {
  const [a, b] = await phones(), q = (await a.l.saveProduct({ name: 'Coffee', unit: 'pc' })).id; await swap(a, b); await a.l.linkStore().append(link('A', a.p)); await b.l.linkStore().append(link('B', q)); await swap(a, b);
  for (const t of [a, b]) { const v = linkRules.mappingView(await t.l.linkStore().eventsFor('s', KEY)); assert.equal(v.status, 'conflict'); assert.deepEqual(v.heads, ['A', 'B']); }
  await a.l.linkStore().append(link('C', q, ['A', 'B'])); await swap(a, b); assert.equal(linkRules.mappingView(await b.l.linkStore().eventsFor('s', KEY)).link.productId, q);
});
test('the scanner\'s own session works on this ledger: unknown, link, linked', async () => {
  const t = await shop(); let k = 0; const session = new ScanSession({ shopId: 's', store: t.l.linkStore(), catalogue: { state: 'unavailable', get: () => null }, person: 'o', deviceId: 'd1', mayCorrect: true, onWithdraw() { }, newId: () => 'n' + ++k, now: () => '2026-12-20T00:00:00Z' });
  const see = () => session.identify(session.begin(), { accepted: { text: '8909081007224', format: 'EAN13' }, seen: [{ text: '8909081007224', format: 'EAN13' }] });
  let r = await see(); assert.equal(r.candidate.lookupStatus, 'UNKNOWN', JSON.stringify(r)); const p = await session.proposeLink(r.candidate, { productId: t.p }); assert.ok(p.ok, JSON.stringify(p));
  const c = await session.confirmLink(p.proposal.proposalId, { checked: p.proposal.checks, typedDigits: '8909081007224' }); assert.ok(c.saved, JSON.stringify(c)); r = await see(); assert.deepEqual([r.candidate.lookupStatus, r.candidate.productId], ['LINKED', t.p]); assert.equal((await t.l.snapshot()).facts.length, 0);
});

test('300 random shops against a separate plain count', async () => {
  let seed = 7; const r = n => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return (seed >> 8) % n; };
  for (let g = 0; g < 300; g++) {
    const t = await shop(), sales = []; let left = 0, cost = 0, net = 0, due = 0, known = true;
    for (let i = 0; i < 12; i++) {
      t.now += 60000; const k = r(5);
      if (k < 2 || !left) { const qty = 1 + r(9), c = r(6) ? r(1000) : null; await t.l.receive({ productId: t.p, qty, costPaise: c }); left += qty; if (c === null) known = false; else cost += c; }
      else if (k === 2) { const qty = 1 + r(left), amount = r(5000), off = r(amount + 1), credit = r(amount - off + 1), pay = amount - off - credit; const s = await t.l.sell({ lines: [{ productId: t.p, qty, amountPaise: amount, discountPaise: off }], payments: [{ way: 'cash', paise: pay }], creditPaise: credit, customerId: t.c }); left -= qty; net += amount - off; due += credit; sales.push({ id: s.id, qty, back: 0, net: amount - off, credit }); }
      else if (k === 3 && sales.length) { const s = sales[r(sales.length)]; if (s.gone || s.back) continue; await t.l.cancel({ targetId: s.id }); s.gone = 1; left += s.qty; net -= s.net; due -= s.credit; }
      else if (k === 4 && sales.length) { const s = sales[r(sales.length)]; if (s.gone || s.back) continue; await t.l.giveBack({ saleId: s.id, lines: [{ productId: t.p, qty: s.qty, restocked: true }], refunds: [{ way: 'cash', paise: s.net - s.credit }], creditCutPaise: s.credit }); s.back = 1; left += s.qty; net -= s.net; due -= s.credit; }
    }
    const f = await t.fig('today'), s = await t.l.snapshot(); assert.equal(s.stock[0].onHand, left); assert.equal(f.netPaise, net); assert.equal(await t.due(), due);
    if (known) assert.equal(s.batches.reduce((x, b) => x + b.costPaise, 0) + f.profit.costPaise, cost, 'every paisa of cost is in the shelf or in the sales');
  }
});
