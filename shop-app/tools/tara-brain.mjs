/* Tara and the reports, in a worker. They get their records through the read-only adapter; nothing here can write.
   Built into frontend/tara/brain.js by tools/build-tara.mjs. */
import { Ledger } from '../frontend/ledger/ledger.mjs';
import { BrowserStore } from '../frontend/ledger/store.mjs';
import { shopReadAdapter } from '../frontend/ledger/adapter.mjs';
import { ShopReader } from '../../backend/shop/contract.js';
import { report } from '../../backend/shop/reports.js';
import { Outlook } from '../../backend/forecast/outlook.js';
import { AppTara, withSizes } from './app-tara.mjs';
import { toCsv } from '../../frontend/shop/csv.js';

let person = null, tara = null; const model = HAS_MODEL ? fetch('model.json').then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null);
async function setup({ shopId, person: p, device }) {
  tara?.reset(); person = p; const m = await model; if (person !== p) return; // the last person set counts
  tara = new AppTara({ reader: new ShopReader(withSizes(shopReadAdapter(new Ledger({ shopId, store: new BrowserStore(), session: async () => person, device })))), shopId, model: m, lang: 'auto' }); // person: from the page's login, never from the text of a question
}
async function makeReport({ kind, which }) {
  const mine = tara, r = await mine.plain.open(mine.shopId); if (mine !== tara) return { stale: true }; if (!r.ok) return { ok: false, why: r.code };
  const { view } = r; return { ...report(view, new Outlook(view, mine.model), kind, which), can: view.viewer.can, estimates: !!mine.model, products: Object.fromEntries(view.products.map(p => [p.id, { name: p.name, unit: p.unit, leadDays: p.leadDays, caseSize: p.caseSize }])) };
}
const DO = { setup, report: makeReport, ask: ({ text }) => tara.ask(text), choose: ({ option }) => tara.choose(option), forget: () => tara.reset(), csv: async a => { const r = await makeReport(a); return r.ok && r.can.export ? { ok: true, text: toCsv(r) } : { ok: false }; } };
let turn = Promise.resolve(); // setup always ends before the next question begins
self.onmessage = ({ data: { id, what, value } }) => { const run = async () => { try { self.postMessage({ id, result: await DO[what](value ?? {}) }); } catch (e) { self.postMessage({ id, error: String(e?.message ?? e) }); } }; if (what === 'setup') turn = turn.then(run); else turn.then(run); };
