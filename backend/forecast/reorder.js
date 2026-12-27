// A suggestion with its arithmetic. It never places an order and never assumes
// how long a supplier takes.
import { addDays, daysBetween } from "../shop/time.js";

/**
 * estimate(h) -> result of demand() for 7, 15 or 30 days
 * stock: { usable, incoming, batches: [{ qty, lastDay|null }] }  confirmed deliveries only
 * soldToday: units already sold today; they are taken out of today's part of the estimate
 * rules: { leadDays|null, reviewDays, caseSize, minOrder, shelfLifeDays }
 */
export function reorder({ today, estimate, stock, rules, soldToday = 0 }) {
  const { leadDays, reviewDays = 7, caseSize = 1, minOrder = 0, shelfLifeDays = null } = rules;
  if (!Number.isInteger(leadDays) || leadDays < 0) return { ok: false, why: "NO_LEAD_TIME" };
  if (!stock || !Number.isFinite(stock.usable)) return { ok: false, why: "STOCK_UNKNOWN" };
  const flags = [], long = leadDays + reviewDays;
  // Never more than can be sold before the date runs out.
  const cover = shelfLifeDays ? Math.max(1, Math.min(long, leadDays + shelfLifeDays)) : long, h = [7, 15, 30].find((d) => d >= cover);
  if (!h) return { ok: false, why: "TOO_FAR", cover };
  const e = estimate(h);
  if (!e.ok) return { ok: false, why: e.why, knownDays: e.knownDays, cover };
  const part = cover / h, perDay = e.units / h, expected = Math.max(0, Math.round(e.units * part - Math.min(soldToday, perDay)));
  if (cover < long) flags.push("SHORT_LIFE");
  const reserve = Math.ceil(Math.max(0, (e.high ?? e.units) - e.units) * part - 1e-9);
  // Packets that pass their date before they can be sold do not help.
  let soldBefore = 0, wasted = 0;
  for (const b of [...(stock.batches ?? [])].filter((b) => b.lastDay).sort((a, z) => (a.lastDay < z.lastDay ? -1 : 1))) {
    const days = daysBetween(today, b.lastDay) + 1;
    if (days >= cover) break;
    const can = Math.max(0, Math.floor(perDay * days) - soldBefore), used = Math.min(b.qty, can);
    soldBefore += used;
    wasted += b.qty - used;
  }
  wasted = Math.min(wasted, stock.usable);
  if (wasted > 0) flags.push("EXPIRES_FIRST");
  const have = stock.usable - wasted, incoming = stock.incoming ?? 0;
  const need = Math.max(0, expected + reserve - have - incoming);
  let order = need;
  if (order > 0 && order < minOrder) { order = minOrder; flags.push("MIN_ORDER"); }
  if (order > 0 && caseSize > 1 && order % caseSize) { order = Math.ceil(order / caseSize) * caseSize; flags.push("ROUNDED_TO_CASE"); }
  if (shelfLifeDays && order > 0 && have + incoming + order > Math.max(1, perDay * (leadDays + shelfLifeDays))) flags.push("MAY_EXPIRE");
  const daysLeft = perDay > 0 ? Math.floor(have / perDay) : null;
  return { ok: true, order, need, expected, reserve, usable: stock.usable, wasted, incoming, cover, leadDays, reviewDays, caseSize, minOrder, daysLeft, runsOutOn: daysLeft === null ? null : addDays(today, daysLeft),
    runsOutBeforeDelivery: daysLeft !== null && daysLeft < leadDays, flags, estimate: e };
}
