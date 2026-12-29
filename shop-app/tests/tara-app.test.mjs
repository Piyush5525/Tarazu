/* What the app adds around Tara (tools/app-tara.mjs): node --test tests/tara-app.test.mjs. Made-up practice shop, no phone. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ShopReader } from '../../backend/shop/contract.js';
import { PracticeAdapter } from '../../backend/shop/practice.js';
import { AppTara, reword, splitSize, withSizes } from '../tools/app-tara.mjs';
const NOW = Date.parse('2026-12-25T19:30:00+05:30');
const start = change => { const a = new PracticeAdapter({ now: () => NOW }); return new AppTara({ reader: new ShopReader(withSizes({ viewer: s => a.viewer(s), read: async s => { const b = await a.read(s); return change ? change(b) : b; } })), shopId: 'practice' }); };
// the practice shop as this app keeps it: the size only in the name
const inName = b => ({ ...b, products: b.products.map(({ packSize, packUnit, aliases, nameHi, ...p }) => p) });

test('one clear size is taken out of a name, anything doubtful is left alone', () => {
  assert.deepEqual(splitSize('Bath Soap 100 g'), { base: 'Bath Soap', packSize: 100, packUnit: 'g' }); assert.deepEqual(splitSize('Cola 1.5L'), { base: 'Cola', packSize: 1.5, packUnit: 'l' });
  for (const n of ['Soap 4 x 50 g', '5 Star', 'Vitamin C', 'Good Day', '500 g', 'Tea 250 g and 1 kg']) assert.equal(splitSize(n), null, n);
});
test('a product with its size in the name is found with and without the size', async () => {
  const t = start(inName), full = (await t.reader.open('practice')).view.products.filter(p => splitSize(p.name)); assert.ok(full.length > 3); let one = 0;
  for (const p of full) {
    const same = full.filter(x => splitSize(x.name).base === splitSize(p.name).base), whole = await t.ask(`how many ${p.name} are left`); assert.equal(whole.kind, 'answer', p.name + ': ' + whole.text); assert.deepEqual(whole.query.products, [p.id]);
    const short = await t.ask(`how many ${splitSize(p.name).base} are left`); if (same.length === 1 && short.kind === 'answer') { one++; assert.deepEqual(short.query.products, [p.id]); } else assert.equal(short.kind, 'ask', p.name + ' has several sizes, so she must ask');
  }
  assert.ok(one > 0);
  const wrong = await t.ask(`how many ${splitSize(full[0].name).base} 987 g are left`); assert.equal(wrong.kind, 'ask');
});
test('who still has to pay is a question about dues', async () => {
  const t = start(); await t.ask('how much cash came today');
  for (const q of ['which customers still have to pay me', 'who needs to pay me', 'people who are yet to settle their dues']) assert.equal((await t.ask(q)).query?.metric, 'outstanding', q);
  for (const q of ['how much do I have to pay the supplier', 'what do we still have to pay']) assert.equal(reword(q).text, q);
});
test('goods that came back are named, with the money given back', async () => {
  const t = start(), a = await t.ask('did anything come back this month'); assert.equal(a.query.metric, 'refunds'); assert.match(a.lines[0], /returned$|^No goods came back/);
  for (const q of ['is mahine kaun sa maal wapas aaya', 'इस महीने कौन सा सामान वापस आया']) { const b = await t.ask(q); assert.equal(b.query?.metric, 'refunds', q); assert.deepEqual(b.lines.length, a.lines.length, q); }
  for (const q of ['which customers came back today', 'aaj kitna paisa wapas diya']) assert.equal(reword(q).about, undefined);
});
test('a question about the bills gets the bills, also right after dates', async () => {
  const t = start(); for (const q of ['show me the bills made today', 'which bills today', 'aaj ke bill dikhao', 'आज के बिल दिखाओ']) { await t.ask('what expires soon'); const a = await t.ask(q); assert.equal(a.query?.metric, 'bills', q); assert.equal(a.query.period, 'today'); }
  for (const q of ['cancel the bill', 'show me the last bill', 'make a bill for me', 'show the biggest bill']) assert.equal(reword(q).text, q);
});
test('a longer question she does not understand never gets the answer to the one before', async () => {
  const t = start(); await t.ask('what expires soon'); assert.notEqual((await t.ask('tell me something about the counter today')).kind, 'answer');
  await t.ask('how much did I sell today'); const a = await t.ask('and yesterday?'); assert.equal(a.query.metric, 'sales'); assert.equal(a.query.period, 'yesterday');
});

// customers. Expected amounts are written here by hand, in paise.
const DUES = [['a', 'Ramesh Kumar', 13000], ['b', 'Ramesh Singh', 11000], ['c', 'Meena', 5000], ['d', 'Test Customer One', 7000], ['e', 'Sunita Devi', 2500], ['f', 'Ram', 900], ['g', 'Reema', 800]].map(([customerId, name, paise]) => ({ customerId, name, paise }));
const people = (dues = DUES) => start(b => ({ ...b, facts: b.facts.filter(f => !f.customerId), dues }));
test('the whole name decides, in both scripts', async () => {
  const t = people(); for (const [q, id, rs] of [['Ramesh Singh ka kitna udhaar hai', 'b', 110], ['how much does Ramesh Kumar owe me', 'a', 130], ["what is Ramesh Singh's balance", 'b', 110], ['रमेश सिंह पर कितना बाकी है', null], ['रमेश कुमार पर कितना बाकी है', 'a', 130], ['मीना का कितना उधार है', 'c', 50], ['Sunita Devi ka udhaar', 'e', 25], ['सुनीता देवी पर कितना उधार है', 'e', 25], ['राम का कितना उधार है', 'f', 9], ['रीमा का कितना उधार है', 'g', 8], ['Test Customer One ka udhaar kitna hai', 'd', 70]]) {
    const a = await t.ask(q); if (!id) { assert.notEqual(a.kind, 'answer', q); continue; } assert.equal(a.kind, 'answer', q + ': ' + a.text); assert.equal(a.query.customerId, id, q); assert.match(a.text, new RegExp(`₹${rs}(?!\\d)`)); assert.ok(a.text.includes(DUES.find(d => d.customerId === id).name), a.text); assert.doesNotMatch(JSON.stringify([a.text, a.lines, a.options]), /xq/);
  }
});
test('a shared first name: she asks, says no amount, and a tap gives the right person', async () => {
  for (const q of ['Ramesh ka kitna udhaar hai', 'how much does Ramesh owe me', 'रमेश पर कितना बाकी है', 'does Ramesh still have to pay me']) {
    const t = people(), a = await t.ask(q); assert.equal(a.kind, 'ask', q); assert.doesNotMatch(a.text + a.lines, /₹|\d/); assert.deepEqual(a.options.map(o => o.label), ['Ramesh Kumar', 'Ramesh Singh']);
    const b = await t.choose(a.options[1]); assert.equal(b.query.customerId, 'b'); assert.match(b.text, /Ramesh Singh.*₹110(?!\d)|₹110.*Ramesh Singh/); const c = await t.ask('what did he buy yesterday'); assert.notEqual(c.query?.customerId, 'a');
  }
});
test('somebody who is not written down never gets the amount of somebody else', async () => {
  const t = people(); for (const q of ['Test Customer Two ka udhaar kitna hai', 'Ramesh Gupta ka udhaar kitna hai', 'how much does Meena Sharma owe me', 'Suresh ka udhaar kitna hai']) { const a = await t.ask(q); assert.notEqual(a.kind, 'answer', q + ': ' + a.text); assert.doesNotMatch(a.text, /₹/); }
});
test('two customers with the very same name are told apart by what they owe', async () => {
  const a = await people([{ customerId: 'x', name: 'Asha', paise: 1000 }, { customerId: 'y', name: 'Asha', paise: 2000 }]).ask('how much does Asha owe me'); assert.deepEqual(a.options.map(o => o.label), ['Asha (₹10)', 'Asha (₹20)']);
});
test('the list of everybody keeps every name', async () => { const a = await people().ask('who owes me money'); assert.match(a.lines.join(' '), /Ramesh Kumar: ₹130 Ramesh Singh: ₹110/); });
test('a product is not taken for a customer who shares a word with it', async () => {
  const dues = [{ customerId: 'z', name: 'Red Sharma', paise: 4000 }], t = people(dues), id = (await t.plain.open('practice')).view.products.find(p => /^red bull/i.test(p.name)).id;
  const a = await t.ask('red bull kitna bacha hai'); assert.ok(a.kind === 'answer' ? a.query.products.includes(id) : a.options.some(o => o.query.products?.includes(id)), a.text); assert.equal((await t.ask('Red Sharma ka udhaar kitna hai')).query.customerId, 'z');
});

// a shop whose first day is today, counted by hand: tea 3 sold, soap 1 sold, salt none; soap has no date on the pack
const AT = NOW - 3600000, first = change => { const ids = ['tea', 'soap', 'salt']; return start(b => { const s = { ...b, products: ids.map(id => ({ id, name: 'New ' + id, unit: 'pc', category: 'Other', since: '2026-12-25', lowStock: 1 })), dues: [], facts: [{ id: 'f1', type: 'sale', at: AT, lines: [['tea', 3, 3000], ['soap', 1, 4000]].map(([productId, qty, amountPaise]) => ({ productId, qty, amountPaise, costPaise: 1000 })), payments: [{ way: 'cash', paise: 7000 }], creditPaise: 0 }], batches: [{ id: 'b1', productId: 'tea', qty: 5, date: { kind: 'best_before', exact: 'month', value: '2028-08' } }, { id: 'b2', productId: 'soap', qty: 5, date: null, noDateOnPack: true }, { id: 'b3', productId: 'salt', qty: 5, date: { kind: 'expiry', exact: 'month', value: '2026-12' } }], stock: ids.map(productId => ({ productId, onHand: 5 })) }; return change ? change(s) : s; }); };
test('sold least is answered on the first day too', async () => {
  for (const q of ['aaj sabse kam kya bika', 'what sold the least today', 'आज सबसे कम क्या बिका']) { const a = await first().ask(q); assert.equal(a.kind, 'answer', q + ': ' + a.text); assert.match(a.text, /New soap/, a.text); assert.match(a.lines.join(' '), /New tea/); assert.doesNotMatch(a.text, /no sales|darj nahi|दर्ज नहीं/i); }
  const none = await first(s => ({ ...s, facts: [] })).ask('what sold the least today'); assert.match(none.text, /No sales are recorded/);
});
test('the date of one product is told, however far away', async () => {
  const t = first(), a = await t.ask('New tea ki expiry kab hai'); assert.match(a.text, /New tea: 5 nag, best before Aug 2028/); assert.match((await t.ask('when does New soap expire')).text, /no date on the pack/); assert.match([(await t.ask('when does New salt expire'))].map(x => x.text + x.lines).join(), /expiry Dec 2026/);
});
test('nothing written down is never told as 0', async () => {
  const t = first(); for (const q of ['kal kitna munafa hua tha', 'what was the profit yesterday', 'कल कितना मुनाफ़ा हुआ था', 'how much cash came yesterday', 'how many bills yesterday']) { const a = await t.ask(q); assert.equal(a.kind, 'answer', q + ': ' + a.text); assert.doesNotMatch(a.text + a.lines, /₹|: 0/, q); }
  assert.match((await t.ask('what is the profit today')).text, /₹50/); const pick = await t.ask('yesterday'); const o = pick.options.find(o => o.query.metric === 'profit'); if (o) assert.doesNotMatch((await t.choose(o)).text, /₹/);
});
