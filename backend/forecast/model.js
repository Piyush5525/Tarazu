// Demand estimates on the phone. The twin of training/common.py and methods.py;
// training/parity.mjs holds the two together. No training happens here.
//
// history: one entry per business day, ending the day BEFORE `date`.
//   units[]  units sold        state[]  1 normal, 0 records missing, 2 ran out
//   promo[]  1 if sold at a discount that day
import { addDays, weekday } from "../shop/time.js";

// Printed in every calendar, so they are known in advance. Same list as in training.
export const HOLIDAYS = new Set(["2025-08-15", "2025-08-27", "2025-10-02", "2025-10-20", "2025-10-21", "2025-12-25", "2026-01-14", "2026-01-26", "2026-03-04", "2026-03-21", "2026-08-15", "2026-08-28", "2026-10-02", "2026-11-08", "2026-11-09"]);
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

/** Always the same length: days before the first entry count as missing. */
function tail({ units, state, promo }, w) {
  const pad = Math.max(0, w - units.length), fill = Array(pad).fill(0);
  return { u: [...fill, ...units.slice(-w)], k: [...fill, ...state.slice(-w)], p: [...fill, ...(promo ?? []).slice(-w)] };
}

export function features(history, date, h) {
  const n = 56, { u, k, p } = tail(history, n), idx = u.map((_, i) => i).filter((i) => k[i] === 1);
  const known = (w) => idx.filter((i) => i >= n - w).map((i) => u[i]);
  const a28 = known(28), a56 = known(56);
  if (a56.length < 14 || !a28.length) return null;
  const level = mean(a28), base56 = mean(a56);
  if (level <= 0) return { level: 0, x: null, a56: base56 };
  const m = (w) => { const a = known(w); return a.length ? mean(a) / level : 1; };
  const prev = idx.filter((i) => i >= n - 28 && i < n - 14).map((i) => u[i]), last14 = known(14), first = addDays(date, -n);
  let mix = 0, holidays = 0;
  for (let j = 0; j < h; j++) {
    const day = addDays(date, j), d = weekday(day), same = idx.filter((i) => weekday(addDays(first, i)) === d).map((i) => u[i]);
    mix += same.length && base56 > 0 ? ((mean(same) / base56) * same.length + 3) / (same.length + 3) : 1;
    if (HOLIDAYS.has(day)) holidays++;
  }
  let since = 56;
  for (let i = n - 1; i >= 0; i--) if (u[i] > 0) { since = n - 1 - i; break; }
  const last = (a, w) => a.slice(-w), count = (a, f) => a.filter(f).length;
  return {
    level, a56: base56,
    x: [m(7), m(14), base56 / level, Math.sqrt(mean(a28.map((z) => (z - level) ** 2))) / level, count(a28, (z) => z === 0) / a28.length, Math.max(...a28) / level,
      Math.log1p(level), a56.length / 56, count(last(k, 28), (z) => z === 2) / 28, last14.length && prev.length ? (mean(last14) - mean(prev)) / level : 0, mix / h, Math.min(since, 30) / 30,
      count(last(p, 14), (z) => z > 0) / 14, count(last(p, 28), (z) => z > 0) / 28, holidays, h],
  };
}

export function groupOf({ units, state }) {
  if (units.length < 56) return "new";
  if (state.slice(-56).filter((k) => k === 1).length / 56 < 0.85) return "incomplete";
  const a = units.slice(-28).filter((_, i) => state.slice(-28)[i] === 1);
  if (!a.length || a.filter((z) => z === 0).length / a.length > 0.5) return "sparse";
  return mean(a) >= 5 ? "fast" : "regular";
}

function simple(name, history, date, h, setting) {
  const n = 180, { u, k } = tail(history, n), known = u.map((_, i) => i).filter((i) => k[i] === 1);
  const val = (w) => known.filter((i) => i >= n - w).map((i) => u[i]), or56 = (a) => (a.length ? a : val(56));
  if (name === "last") return mean(or56(val(h))) * h;
  if (name.startsWith("ma")) return mean(or56(val(+name.slice(2)))) * h;
  if (name === "weekday") {
    let s = 0;
    for (let j = 0; j < h; j++) {
      const d = weekday(addDays(date, j)), same = known.filter((i) => i >= n - 28 && weekday(addDays(date, i - n)) === d).map((i) => u[i]);
      s += mean(or56(same));
    }
    return s;
  }
  const a = known.map((i) => u[i]);
  if (name === "ses") {
    let s = mean(a.slice(0, 14));
    for (const z of a.slice(14)) s += setting * (z - s);
    return s * h;
  }
  if (name === "tsb") {
    const head = a.slice(0, 14).filter((z) => z > 0);
    let p = head.length / Math.max(1, Math.min(14, a.length)), q = head.length ? mean(head) : 1;
    for (const z of a.slice(14)) {
      if (z > 0) { p += setting[1] * (1 - p); q += setting[0] * (z - q); }
      else p += setting[1] * (0 - p);
    }
    return p * q * h;
  }
  throw Error("Unknown method " + name);
}
function leaf(tree, x) {
  let i = 0;
  while (tree[i].length > 1) i = Math.fround(x[tree[i][0]]) <= tree[i][1] ? tree[i][2] : tree[i][3];
  return tree[i][0];
}
/** One named method. null: too little history. */
export function estimate(model, name, history, date, h, f = features(history, date, h)) {
  if (!f) return null;
  if (name !== "tree" && name !== "boost") return simple(name, history, date, h, model.tuned[name]);
  if (!f.x) return f.a56 * h;
  let z = model[name].init ?? 0;
  if (name === "tree") z = leaf(model.tree.trees[0], f.x);
  else for (const t of model.boost.trees) z += model.boost.rate * leaf(t, f.x);
  return Math.max(0, z) * f.level * h;
}

/** What the lab uses. `units` may be a fraction; whoever shows it rounds it. */
export function demand(model, history, date, h) {
  const knownDays = history.state.slice(-56).filter((k) => k === 1).length;
  if (!model.use?.[h]) return { ok: false, why: "NO_MODEL", knownDays };
  const f = features(history, date, h);
  if (!f) return { ok: false, why: "LITTLE_HISTORY", knownDays };
  const group = groupOf(history);
  // Added AFTER the final test, to say less and not more: 30-day estimates for
  // products known for under 8 weeks were about a third too low.
  if (h >= 30 && group === "new") return { ok: false, why: "NEW_PRODUCT", knownDays };
  const method = model.use[h][group], units = estimate(model, method, history, date, h, f);
  let b = 0;
  while (b < model.edges.length && model.edges[b] < units) b++;
  const r = model.ranges[h + ":" + b], w = Math.max(units, 0.5);
  // Eight in ten earlier totals fell inside. Measured on practice data, not a promise.
  return { ok: true, units, low: r ? Math.max(0, units + r[0] * w) : null, high: r ? units + r[1] * w : null, method, group, knownDays, from: date, days: h, model: model.version, trainedOn: model.trainedOn };
}
