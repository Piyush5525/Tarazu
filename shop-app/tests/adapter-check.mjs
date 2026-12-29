/* Puts the FICTIONAL checked shop into an empty test ledger with the ledger's own calls, then gives its adapter.
   Run from the Tarazu folder:  node tools/check-adapter.mjs ../tests/adapter-check.mjs
   Never point this at a real shop. */
import { Ledger } from '../frontend/ledger/ledger.mjs';
import { MemoryStore } from '../frontend/ledger/store.mjs';
import { shopReadAdapter } from '../frontend/ledger/adapter.mjs';

export async function fill({ fixture, store = new MemoryStore(), shopId = 'test-ledger', newId }) {
  let now = fixture.facts[0].at - 3600000, person = { id: 'test-owner', role: 'owner' };
  const ledger = new Ledger({ shopId, store, session: async () => person, clock: () => now, device: { id: fixture.sync.devices[0].id, name: fixture.sync.devices[0].name }, ...(newId && { newId }) });
  await ledger.begin({ name: fixture.shop.name, practice: true });
  const product = {}, customer = {}, batch = {}, entry = {};
  for (const { id, ...p } of fixture.products) product[id] = (await ledger.saveProduct(p)).id;
  for (const d of fixture.dues) customer[d.customerId] = (await ledger.addCustomer({ name: d.name })).id;
  for (const f of [...fixture.facts].sort((a, b) => a.at - b.at)) {
    now = f.at; let r;
    if (f.type === 'receipt') { const b = fixture.batches.find(x => x.id === f.batchId); r = await ledger.receive({ productId: product[f.productId], qty: f.qty, costPaise: f.costPaise, date: b?.date ?? null, noDateOnPack: b?.noDateOnPack ?? false }); batch[f.batchId] = r.id; }
    // no cost is given here: the ledger finds it from the batch it sells
    else if (f.type === 'sale') r = await ledger.sell({ lines: f.lines.map(l => ({ productId: product[l.productId], qty: l.qty, amountPaise: l.amountPaise, discountPaise: l.discountPaise })), payments: f.payments, creditPaise: f.creditPaise, customerId: f.customerId ? customer[f.customerId] : null });
    else if (f.type === 'return') r = await ledger.giveBack({ saleId: entry[f.saleId], lines: f.lines.map(l => ({ productId: product[l.productId], qty: l.qty, restocked: l.restocked })), refunds: f.refunds, creditCutPaise: f.creditCutPaise });
    else if (f.type === 'repayment') r = await ledger.repay({ customerId: customer[f.customerId], paise: f.paise, way: f.way });
    else if (f.type === 'adjust') { const from = fixture.facts.filter(x => x.type === 'receipt' && x.productId === f.productId && x.at < f.at); if (from.length !== 1) throw Error('Which batch? ' + f.id); r = await ledger.writeOff({ batchId: batch[from[0].batchId], qty: -f.qty, why: f.why }); }
    else throw Error('Not in this ledger yet: ' + f.type);
    entry[f.id] = r.id;
  }
  for (const g of fixture.sync.gaps) await ledger.markGap(g);
  await ledger.noteSync({ lastSuccessAt: fixture.sync.lastSuccessAt, offline: false, devices: fixture.sync.devices });
  return { ledger, store, product, customer, batch, entry, at: ms => { now = ms; }, as: p => { person = p; } };
}
export async function openShop({ fixture, person, now }) {
  const t = await fill({ fixture }); t.at(now); t.as(person);
  return { ...shopReadAdapter(t.ledger), shopId: t.ledger.shopId };
}
