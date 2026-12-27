// EXPERIMENT. Sorts the text of a code box into five fields. Every value is a
// suggestion for a person to compare with the pack. Nothing is worked out:
// no missing digit, no date from a shelf life, no guess which date is which.
import { parseLabel, readDates } from "./parse.js";

export const FIELDS = ["mrp", "made", "bestBefore", "expiry", "batch"];
const HEADS = [
  ["mrp", /M\.?\s?R\.?\s?P\b\.?/],
  ["unit", /UNIT\s?SALE\s?PRICE|(?:₹|\bRS\.?|[({<%#~])?\s*PER\s?(?:G|GM|ML|KG|L|UNIT)\b|\bU\.?S\.?P\b\.?/],
  ["made", /\b(?:MF[GD0]|PKD|PACKED|PKG)\b\.?(?:\s*(?:ON|DATE|DT)\b\.?)?|DATE OF (?:MFG|MANUFACTURE|PACKING)/],
  ["bestBefore", /BEST\s?BEFORE(?:\s*DATE)?|\bBB[ED]?\b/],
  ["expiry", /\bEXP(?:IRY)?\b\.?(?:\s*(?:DATE|DT)\b\.?)?|USE\s?BY(?:\s*DATE)?/],
  ["batch", /\bBATCH(?:\s*(?:NO|NUMBER)\b)?\.?|\bLOT(?:\s*NO\b)?\.?|\bB\.?\s?NO?\b\.?/],
  ["size", /NET\s?(?:WT|WEIGHT|QTY|QUANTITY)\b\.?/],
  ["serves", /\bNS\b|(?:NO\.?\s?OF\s?)?SERV(?:ES|INGS)\b(?:\s?PER\s?PACK\b)?|PER\s?PACK\b/],
];
const isDateHead = (f) => f === "made" || f === "bestBefore" || f === "expiry";
/** Headings in a line, in printed order, and what is left without them. */
export function headings(line) {
  let rest = line.toUpperCase();
  const found = [];
  for (const [field, pattern] of HEADS)
    rest = rest.replace(new RegExp(pattern, "g"), (raw, at) => {
      found.push({ field, at, end: at + raw.length });
      return " ".repeat(raw.length);
    });
  return { found: found.sort((a, b) => a.at - b.at), rest };
}
const MONTH = "JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|[O0]CT|N[O0]V|DEC";
// Letters the maker prints right before a date, without a space.
const BEFORE = { P: "made", PR: "made", PD: "made", PKD: "made", M: "made", MF: "made", MFD: "made", MFG: "made", E: "expiry", EX: "expiry", EXP: "expiry", UB: "expiry", BB: "bestBefore", BBE: "bestBefore" };
/**
 * Dates of one line. O and 0 look alike, so N0V is NOV and 1O is 10. Any other
 * strange character makes the date unclear; it is never replaced.
 */
export function dates(line) {
  const s = line.toUpperCase(), out = [];
  // The BY of USE BY is part of a heading, not letters that belong to the date.
  const start = (at, head) => (head && !BEFORE[head.replace(/[ :.]/g, "")] ? at + head.length : at);
  let rest = s.replace(new RegExp(`(?<![A-Z0-9])([A-Z]{1,3})?([0-3O][0-9O])[ .\\-]?(${MONTH})[ .\\-']?((?:20)?[0-9O]{2})(?![0-9])`, "g"), (raw, head, d, m, y, at) => {
    // Three letters like MAR belong to a month, not to a heading.
    const digits = (t) => t.replaceAll("O", "0"), found = readDates(`${digits(d)} ${m.replace("0", "O")} ${digits(y)}`)[0];
    if (found?.meanings.length === 1) out.push({ at: start(at, head), raw, date: found.meanings[0].date, options: [found.meanings[0].date], field: BEFORE[head] ?? null });
    return " ".repeat(raw.length);
  });
  rest = rest.replace(/(?<![A-Z0-9/.\-])([A-Z]{1,3}[ :.]?)?(\d{1,2}([/.\-])\d{1,2}\3(?:20)?\d{2}|\d{2}[/\-]20\d{2})(?![\d/])/g, (raw, head, text, _, at) => {
    const found = readDates(text)[0];
    if (found?.meanings.length) out.push({ at: start(at, head), raw, date: found.meanings[0].date, options: found.meanings.map((m) => m.date), field: BEFORE[head?.replace(/[ :.]/g, "")] ?? null });
    return " ".repeat(raw.length);
  });
  return { dates: out.sort((a, b) => a.at - b.at), rest };
}
/** A code with a time after it: "N1101126 ◊ 21:30". Cut only at a visible space. */
export function withoutTime(text, gaps) {
  const m = text.match(/^(.*?)\s*\d{1,2}:\d{2}$/);
  if (!m || !gaps) return text;
  const at = text.length - text.match(/\d{1,2}:\d{2}$/)[0].length, wide = (i, d) => gaps[i] >= d || text[i - 1] === " ";
  if (at < 4 || !wide(at, 1.8)) return text;
  // A printed diamond or circle before the time is read as a 0. It goes only if
  // it stands apart; a 0 close to the code may belong to it, so nothing is cut.
  const code = text.slice(0, at).trimEnd(), last = code.length - 1;
  if (!/[0OQD]$/.test(code)) return code;
  return wide(last, 1.4) ? code.slice(0, last).trimEnd() : text;
}
/** An MRP whose rupee sign was not read. The sign is often taken for a 3, 7 or F. */
export function priceWithoutSign(text) {
  const head = text.toUpperCase().match(/\bM\.?\s?[RP]\.?\s?[PF]\.?/);
  if (!head) return null;
  const tail = text.toUpperCase().slice(head.index + head[0].length);
  if (!/\d/.test(tail) || /^[\s:.\-]*(?:₹|RS|INR)/.test(tail)) return null;
  const m = tail.match(/^[\s:.]*[\s:](?:[A-Z0-9]\s+)?(\d{1,5})(?:\.(\d{2})|\s?\/-|\.-)(?!\d)/);
  return { paise: m ? +m[1] * 100 + +(m[2] ?? 0) : null, raw: text };
}
const batchLike = (t) => (/^[A-Z0-9][A-Z0-9\-^*]{2,}$/.test(t) && /\d/.test(t) ? t : null);

const FILLER = /\b(?:INCL(?:USIVE)?|(?:OF)?\s*(?:ALL)?\s*TAXES|OF|ALL|DATE|NO)\b/g;
const KIND = { made: "date", bestBefore: "date", expiry: "date", batch: "batch", mrp: "price", unit: "unit" };
/** "13/04/276": a date with a year of three digits. It keeps its place in the column, its value is not used. */
const spoiledDate = (t) => /^\d{1,2}([/.\-])\d{1,2}\1\d{3}$/.test(t);
/** What a line in a column of values is; null for a weight, a count or a time. */
function kindOf(l) {
  const t = l.text.toUpperCase().trim();
  if (l.d.dates.length) return l.d.dates.length === 1 && !l.d.dates[0].field && !l.found.length ? "date" : "unclear";
  if (spoiledDate(t)) return "date";
  if (/^\d{1,2}:\d{2}$/.test(t) || /^\d+(?:\.\d+)?\s*(?:G|GM|KG|ML|L|N)?$/.test(t) && !/^\d{4,}$/.test(t)) return /^\d+\.\d{2}$/.test(t) ? "price" : null;
  if (/\d/.test(t) && (l.found.some((f) => f.field === "unit") || /\bPER$/.test(t))) return "unit";
  if (/^(?:₹|RS\.?)\s*\d+(?:\.\d{1,2})?(?:\s*\/-)?$/.test(t)) return "price";
  return batchLike(t) ? "batch" : t.replace(/[^A-Z0-9]/g, "").length < 3 ? null : "unclear";
}
/**
 * Headings in one column, values in another, not on the same height. They
 * belong together only if both columns have the same kinds in the same order.
 * One missing or extra line, and nothing is assigned.
 */
function columns(seen, height) {
  const heads = seen.filter((l) => l.found.length === 1 && KIND[l.found[0].field] && !/\d/.test(l.text) && l.rest.replace(FILLER, "").replace(/[^A-Z0-9]/g, "").length < 3);
  if (heads.length < 2) return [];
  const edge = Math.max(...heads.map((l) => l.x + l.w));
  let values = seen.filter((l) => l.x > edge - l.h / 2).map((l) => ({ l, kind: kindOf(l) })).filter((v) => v.kind);
  // "200 g" is often read as 2009. It is a weight if the pack names one and there is a real code too.
  if (seen.some((l) => l.found.some((f) => f.field === "size")) && values.filter((v) => v.kind === "batch").length > 1) values = values.filter((v) => !/^\d{1,4}9$/.test(v.l.text));
  const fields = heads.map((l) => l.found[0].field), last = heads.at(-1);
  // The heading of the price per gram comes last. If the frame ends where it would
  // be, it is cut off, not overlooked, and its value (always "per g") is left out.
  if (!fields.includes("unit") && values.at(-1)?.kind === "unit" && last.y + (last.y - heads.at(-2).y) > height) values.pop();
  if (new Set(fields).size < fields.length || values.length !== fields.length || !values.every((v, i) => v.kind === KIND[fields[i]])) return [];
  return values.map((v, i) => ({ field: fields[i], line: v.l }));
}

/** One version of the picture: [{ x, y, w, h, text }] from top to bottom. */
export function sortLines(lines, { height = Infinity } = {}) {
  const out = Object.fromEntries(FIELDS.map((f) => [f, []])), loose = [], groups = [[]], spoiled = [];
  let mixed = false;
  const add = (field, value, raw, how, line) => {
    // Sideways print touches this line: which characters belong to the code is not clear.
    if (line?.mixed) return void (mixed = true);
    if (!out[field].some((o) => o.value === value)) out[field].push({ value, raw, how });
  };
  const seen = lines.filter((l) => l.text).map((l) => ({ ...l, ...headings(l.text), ...{ d: dates(l.text) } }));
  const pairs = columns(seen, height), placed = new Set(pairs.map((p) => p.line)), how = "same order as the headings";
  for (const { field, line } of pairs) {
    if (KIND[field] === "date" && !line.d.dates.length) spoiled.push(field);
    else if (KIND[field] === "date") for (const o of line.d.dates[0].options) add(field, o, line.d.dates[0].raw, how);
    if (field === "batch") add(field, line.text.toUpperCase().trim(), line.text, how, line);
  }
  const heads = [], values = [];
  for (const l of seen) {
    const left = l.rest.replace(/[^A-Z0-9]/g, "");
    const isHead = l.found.length && !l.d.dates.length && left.length < 3;
    if (!isHead) values.push(l);
    // "B. NO.: 10/11/26 & 09/04/27": the next column was read into the line. The heading still counts.
    const joined = l.found.length && l.d.dates.length && !l.found.some((f) => isDateHead(f.field)) && l.found.at(-1).end <= l.d.dates[0].at && /^\s*:\s*$/.test(l.text.slice(l.found.at(-1).end, l.d.dates[0].at));
    if (isHead) heads.push(l);
    else if (joined) heads.push({ ...l, text: l.text.slice(0, l.d.dates[0].at) });
  }
  // "NS/BN/₹ PER g:" is one group of three headings, "MFD./USE BY:" one of two.
  for (const l of heads) {
    // "NO. OF SERVES" and "PER PACK" on two lines are one heading.
    for (const f of l.found) if (groups.at(-1).at(-1) !== f.field) groups.at(-1).push(f.field);
    if (/:\W*\w{0,2}$/.test(l.text)) groups.push([]);
  }
  // One date heading and one date only: with more, a missed line would mix them up.
  const single = groups.flat().filter(isDateHead).length === 1 && values.reduce((n, l) => n + l.d.dates.length, 0) === 1;
  for (const l of values) {
    if (placed.has(l)) continue;
    const text = l.text.toUpperCase();
    if (l.d.dates.length) {
      const plain = l.d.dates.filter((d) => !d.field && !l.found.some((f) => f.end <= d.at + 1 && isDateHead(f.field)));
      const fits = groups.map((g) => g.filter(isDateHead)).filter((g) => g.length === l.d.dates.length && (g.length > 1 || single));
      for (const [i, d] of l.d.dates.entries()) {
        const own = l.found.filter((f) => f.end <= d.at + 1 && isDateHead(f.field)).at(-1);
        const field = d.field ?? own?.field ?? (plain.length === l.d.dates.length && fits.length === 1 ? fits[0][i] : null);
        for (const o of d.options) if (field) add(field, o, d.raw, d.field || own ? "heading next to it" : "order of the headings");
          else if (!loose.some((x) => x.value === o)) loose.push({ value: o, raw: d.raw });
      }
    }
    const head = l.found.find((f) => f.field === "batch");
    if (head) {
      const next = l.found.find((f) => f.at > head.at)?.at ?? text.length, t = text.slice(head.end, next).trim().replace(/^[:.\- ]+/, "").split(/[ /,;]/).filter((x, i, all) => i === 0 || (i === 1 && all[0].length === 1)).join(" ");
      if (batchLike(t) || (/^[A-Z] /.test(t) && batchLike(t.slice(2)))) add("batch", t, l.text, "heading next to it", l);
    } else if (!l.d.dates.length && !l.found.length) {
      const parts = withoutTime(text, l.gaps).split("/").map((p) => p.trim()), g = groups.filter((x) => x.includes("batch") && x.length === parts.length);
      if (g.length === 1 && batchLike(parts[g[0].indexOf("batch")])) add("batch", parts[g[0].indexOf("batch")], l.text, parts.length > 1 ? "order of the headings" : "heading near it", l);
    }
  }
  const bare = seen.map((l) => priceWithoutSign(l.text));
  let unsigned = false;
  for (const p of bare) if (p) { unsigned = true; if (p.paise) add("mrp", p.paise, p.raw, "MRP heading, no ₹ read"); }
  const label = parseLabel(seen.map((l, i) => (bare[i] ? "" : l.text)).join("\n"), { camera: true }).fields;
  if (label.mrpPaise.state !== "missing") for (const p of label.mrpPaise.state === "read" ? [label.mrpPaise.value] : label.mrpPaise.options) add("mrp", p, label.mrpPaise.raw, "MRP heading");
  if (label.shelfLife.state !== "missing" && label.shelfLife.raw) add("bestBefore", label.shelfLife.raw.trim(), label.shelfLife.raw, "printed as a time span");
  return { fields: out, loose, mixed, unsigned, spoiled };
}
/**
 * Prices and codes in one line that no heading names: "125.00", "6482". They
 * are only listed. Which one is the MRP or the batch, a person says.
 */
export function withoutName(line) {
  const found = headings(line).found.map((f) => f.field), out = [];
  if (found.some((f) => f === "unit" || f === "size" || f === "serves")) return out;
  const add = (kind, value, signed) => { if (!out.some((o) => o.kind === kind && o.value === value)) out.push({ kind, value, raw: line, ...(kind === "price" && !signed && { unsigned: true }) }); };
  let rest = headings(dates(line).rest).rest;
  // A date that could not be read must not come back as a code.
  if (found.some(isDateHead) && !dates(line).dates.length) return out;
  // Pieces of a date with a digit too many are no codes.
  rest = rest.replace(/(?<!\d)\d{1,2}([/.])\d{1,2}\1\d{2,5}(?!\d)/g, " ").replace(/\d{1,2}:\d{2}(?!\d)/g, " ").replace(/(?<![A-Z0-9])\d+(?:\.\d+)?\s*(?:G|GM|GMS|KG|ML|L|N|KCAL|KJ|%)(?![A-Z0-9])/g, " ");
  rest = rest.replace(/(?<![\d.])(\d{1,5})(?:\.(\d{2})(?![\d.])|\s?\/-|\.-|-(?![A-Z0-9]))/g, (raw, whole, part, at, all) => {
    const each = /^\s*(?:\/|PER)\s*(?:M[L1I]?|GM?|KG?|L)(?![A-Z0-9])/.test(all.slice(at + raw.length)); // "0.50/ml" is the price of one ml
    if (+whole && !each) add("price", +whole * 100 + +(part ?? 0), /(?:₹|\bRS\.?|\bINR)\s*$/.test(all.slice(0, at)));
    return " ".repeat(raw.length);
  });
  const parts = rest.split(/[\s/,;|()]+/).map((p) => p.replace(/^[^A-Z0-9]+|[^A-Z0-9^*]+$/g, ""));
  for (const [i, p] of parts.entries()) {
    if (!batchLike(p) || (p.match(/\d/g)?.length ?? 0) < 2 || /^\d{9,}$/.test(p)) continue; // nine digits and more: a phone number or a barcode
    // "V 7467A16J26": a single letter before it, with only a space between, may belong to it.
    add("code", new RegExp(`(?<![A-Z0-9])[A-Z] ${p.replace(/[\^*]/g, "\\$&")}`).test(rest) && /^[A-Z]$/.test(parts[i - 1] ?? "") ? parts[i - 1] + " " + p : p);
  }
  return out;
}
/**
 * lines as readText returns them. All versions are sorted on their own; what
 * more versions say comes first. Agreement is not proof: a character can be
 * read wrongly the same way every time.
 */
export function suggest(lines, { today = new Date(), height } = {}) {
  const n = lines[0]?.readings.length ?? 0, fields = Object.fromEntries(FIELDS.map((f) => [f, []])), loose = [];
  const spoiled = new Set();
  let mixed = false, unsigned = false;
  const note = (list, o) => { const had = list.find((x) => x.value === o.value); if (had) had.votes++; else list.push({ ...o, votes: 1 }); };
  for (let v = 0; v < n; v++) {
    const one = sortLines(lines.map((l) => ({ x: l.x, y: l.y, w: l.w, h: l.h, mixed: l.mixed, gaps: l.readings[v].gaps, text: l.readings[v].score >= 0.6 ? l.readings[v].text : "" })), { height });
    for (const f of FIELDS) one.fields[f].forEach((o) => note(fields[f], o));
    one.loose.forEach((o) => note(loose, o));
    if (one.mixed) mixed = true;
    if (one.unsigned) unsigned = true;
    one.spoiled.forEach((f) => spoiled.add(f));
  }
  const all = [...FIELDS.map((f) => fields[f]), loose];
  for (const list of all) list.sort((a, b) => b.votes - a.votes);
  const warnings = [], year = today.getFullYear(), first = (f) => fields[f][0]?.value;
  for (const f of ["made", "expiry"]) for (const o of fields[f]) if (Math.abs(+o.value.slice(0, 4) - year) > 5) warnings.push({ field: f, code: "YEAR_LOOKS_WRONG", value: o.value });
  for (const end of ["expiry", "bestBefore"]) if (first("made") && /^\d{4}-/.test(first(end) ?? "") && first(end) < first("made").slice(0, first(end).length)) warnings.push({ field: end, code: "BEFORE_IT_WAS_MADE", value: first(end) });
  for (const f of spoiled) warnings.push({ field: f, code: "DATE_NOT_CLEAN", value: null });
  // Without the sign, 370 may be ₹70. If the readings differ, none is shown.
  if (unsigned && fields.mrp.length > 1) fields.mrp = [];
  if (unsigned) warnings.push({ field: "mrp", code: fields.mrp.length ? "NO_RUPEE_SIGN" : "PRICE_UNCLEAR", value: null });
  // A code has no check digit. One that only a single reading gives is not offered.
  if (n > 1 && fields.batch.length && fields.batch[0].votes < 2) { fields.batch = []; warnings.push({ field: "batch", code: "CODE_UNCLEAR", value: null }); }
  if (mixed) { fields.batch = []; warnings.push({ field: "batch", code: "SIDEWAYS_PRINT_TOUCHES", value: null }); }
  // Where the reader itself sees two possible characters, or its readings differ.
  const batch = fields.batch[0];
  if (batch) {
    const doubt = new Map();
    for (const l of lines) for (const r of l.readings) {
      const at = r.text.toUpperCase().indexOf(batch.value);
      if (at >= 0) for (let i = 0; i < batch.value.length; i++) for (const c of r.alike?.[at + i] ?? "") doubt.set(i, new Set([...(doubt.get(i) ?? []), c]));
    }
    for (const o of fields.batch.slice(1)) if (o.value.length === batch.value.length) [...o.value].forEach((c, i) => c !== batch.value[i] && doubt.set(i, new Set([...(doubt.get(i) ?? []), c])));
    for (const [i, set] of [...doubt].sort((a, b) => a[0] - b[0])) warnings.push({ field: "batch", code: "COULD_BE_ANOTHER", value: `Character ${i + 1} (${batch.value[i]}) could also be ${[...set].join(" or ")}` });
  }
  // Only for a field that is still empty, and only what two readings agree on.
  const unnamed = [];
  for (let v = 0; v < n; v++) {
    const now = new Set();
    for (const l of lines) if (l.readings[v].score >= 0.6) for (const o of withoutName(l.readings[v].text)) {
      const key = o.kind + o.value, had = unnamed.find((x) => x.kind + x.value === key);
      if (now.has(key)) continue;
      now.add(key);
      if (had) had.votes++; else unnamed.push({ ...o, votes: 1, for: o.kind === "price" ? ["mrp"] : /^\d{1,5}$/.test(o.value) ? ["batch", "mrp"] : ["batch"] });
    }
  }
  for (const o of unnamed) o.for = o.for.filter((f) => !fields[f].length);
  // 3125.00 in two readings and 125.00 in one: the 3 may be the ₹ sign, so both are listed.
  const agreed = (o) => o.votes >= Math.min(2, n), pair = (a, b) => a.kind === "price" && b.kind === "price" && a !== b && [[a, b], [b, a]].some(([p, q]) => String(p.value).slice(1) === String(q.value));
  const list = unnamed.filter((o) => o.for.length && (agreed(o) || unnamed.some((x) => agreed(x) && x.for.length && pair(o, x)))).sort((a, b) => b.votes - a.votes).slice(0, 8);
  return { versions: n, fields, unnamed: list, loose: loose.filter((o) => !FIELDS.some((f) => fields[f].some((x) => x.value === o.value))), warnings, saved: false };
}
