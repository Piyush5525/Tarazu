// Runs in a worker, so counting and forecasting never freeze the page. The page
// only ever receives finished answers, never the shop's records.
import { ShopReader } from "../../backend/shop/contract.js";
import { PracticeAdapter } from "../../backend/shop/practice.js";
import { report } from "../../backend/shop/reports.js";
import { Outlook } from "../../backend/forecast/outlook.js";
import { Tara } from "../../backend/tara/tara.js";
import { toCsv } from "./csv.js";

const loaded = performance.now();
let at = null, adapter, tara;
const ready = fetch("./model.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
const now = () => (at === null ? Date.now() : at + Math.floor(performance.now() - loaded));
async function setup({ shopId, role, lang, clock }) {
  if (clock !== undefined) at = clock;
  const model = await ready;
  adapter = new PracticeAdapter({ now, role });
  if (tara) tara.reset({ shopId }); // drops anything still being worked out for the old shop or person
  tara = new Tara({ reader: new ShopReader(adapter), shopId, model, lang });
  return { shops: adapter.shops, model: model ? { trainedOn: model.trainedOn } : null };
}
async function makeReport({ kind, which }) {
  const shopId = tara.shopId, mine = tara, opened = await tara.reader.open(shopId);
  if (mine !== tara) return { stale: true };
  if (!opened.ok) return { ok: false, why: opened.code };
  const { view } = opened, r = report(view, new Outlook(view, tara.model), kind, which);
  return { ...r, canExport: view.viewer.can.export, can: view.viewer.can, products: Object.fromEntries(view.products.map((p) => [p.id, { name: p.name, unit: p.unit, unitLabel: p.unitLabel }])) };
}
const DO = {
  setup, report: makeReport,
  ask: ({ text, lang }) => { tara.lang = lang; return tara.ask(text); },
  choose: ({ option }) => tara.choose(option),
  forget: () => tara.reset(),
  csv: async (x) => { const r = await makeReport(x); return r.ok && r.canExport ? { ok: true, text: toCsv(r) } : { ok: false }; },
};
self.onmessage = async ({ data: { id, what, value } }) => {
  const t = performance.now();
  try { const result = await DO[what](value ?? {}); self.postMessage({ id, result, ms: performance.now() - t }); }
  catch (e) { self.postMessage({ id, error: String(e?.message ?? e) }); }
};
