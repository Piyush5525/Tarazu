// EXPERIMENT. Turns recognized label text into a draft a person must review.
// It only repeats what is printed. It never fills in a digit, a day or a price,
// and nothing here writes stock or prices. Not part of the scanner or its
// hand-off format.
//
// Every field: { state, value, options, raw, line, why }
//   read      one clear value
//   unsure    something is there; `options` lists what it could mean, value null
//   conflict  different values are printed; value null
//   missing   nothing found
export const SCHEMA = "tarazu.label-draft/0-experimental";
export const FIELDS = ["name", "brand", "variant", "packSize", "mrpPaise", "unitPrice", "manufactured", "packedOn", "bestBefore", "expiry", "shelfLife", "lot"];

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const HINDI_DIGITS = "०१२३४५६७८९";
const plainDigits = (s) => s.replace(/[०-९]/g, (c) => HINDI_DIGITS.indexOf(c));

// Order matters: the first pattern that fits at a place wins.
const TAGS = [
  ["shelfLife", /(?:best\s*before|use\s*(?:by|before|within)|shelf\s*life|consume\s*within|expiry)\s*:?\s*(?:within\s*)?(?=\d{1,3}\s*(?:days?|weeks?|months?|years?)\b)/gi],
  ["shelfLife", /(?=\d{1,3}\s*(?:महीने|माह|दिन|साल|वर्ष))/g],
  ["unitPrice", /(?:u\.?\s?s\.?\s?p\b\.?|unit\s*sale\s*price|price\s*per\s*(?:g|gm|ml|unit|kg|l)\b)/gi],
  ["mrpPaise", /(?:\bm\.?\s?r\.?\s?p\b\.?|max(?:imum|\.)?\s*retail\s*price|अधिकतम\s*खुदरा\s*मूल्य|एम\.?\s?आर\.?\s?पी\.?)/gi],
  ["packedOn", /(?:\bpkd\b\.?|\bpacked\s*(?:on|date)?|\bpkg\.?\s*(?:date|dt)|date\s*of\s*pack(?:ing|aging)|packing\s*date|पैकिंग\s*(?:की\s*)?(?:तिथि|तारीख)|पैक\s*(?:तिथि|दिनांक))/gi],
  ["manufactured", /(?:\bmf[gd]\b\.?(?:\s*(?:date|dt)\b\.?)?|manufactur(?:ed|ing)\s*(?:on|date)|date\s*of\s*(?:mfg|manufacture)\b\.?|निर्माण\s*(?:की\s*)?(?:तिथि|तारीख)|उत्पादन\s*तिथि)/gi],
  ["bestBefore", /(?:best\s*before(?:\s*date)?|\bbb[ed]?\b|सर्वोत्तम)/gi],
  ["expiry", /(?:\bexp(?:iry|ires?)?\b\.?(?:\s*(?:date|dt|on)\b\.?)?|use\s*(?:by|before)(?:\s*date)?|समाप्ति\s*(?:की\s*)?(?:तिथि|तारीख)?)/gi],
  ["lot", /(?:\bbatch\b(?:\s*(?:no|number|code)\b\.?)?|\blot\b(?:\s*(?:no|number)\b\.?)?|\bb\.?\s?no\b\.?|बैच\s*(?:नं|संख्या|नंबर)?\.?)/gi],
  ["packSize", /(?:net\s*(?:wt|weight|qty|quantity|content[s]?|vol(?:ume)?)\b\.?|शुद्ध\s*(?:मात्रा|वजन|वज़न|भार)|नेट\s*(?:वजन|मात्रा))/gi],
  ["name", /^\s*(?:product(?:\s*name)?|item|name\s*of\s*(?:the\s*)?(?:product|commodity)|common\s*name)\s*:/gi],
  ["brand", /^\s*brand(?:\s*name)?\s*:/gi],
  ["variant", /^\s*(?:flavou?r|variant)\s*:/gi],
];

const pad = (n) => String(n).padStart(2, "0");
const realDay = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
const day = (y, m, d) => (realDay(y, m, d) ? { date: `${y}-${pad(m)}-${pad(d)}`, precision: "day" } : null);
const month = (y, m) => (m >= 1 && m <= 12 ? { date: `${y}-${pad(m)}`, precision: "month" } : null);
const year = (s) => (s.length === 2 ? 2000 + +s : +s);

/**
 * Every date printed in a text, with every meaning it can have. 05/06/26 has
 * two and stays undecided. A month without a day stays a month.
 */
export function readDates(text) {
  const out = [], s = plainDigits(text);
  const add = (raw, meanings) => {
    const seen = new Map(meanings.filter(Boolean).map((m) => [m.date, m]));
    if (seen.size) out.push({ raw, meanings: [...seen.values()] });
    else out.push({ raw, meanings: [], problem: "NOT_A_DATE" });
    return " ".repeat(raw.length);
  };
  const name = "(" + MONTHS.join("|") + ")[a-z]*";
  let rest = s
    // 12 JAN 2026, 12-Jan-26
    .replace(new RegExp(`\\b(\\d{1,2})[\\s./-]*${name}[\\s.,/'-]*(\\d{4}|\\d{2})\\b`, "gi"), (raw, d, m, y) => add(raw, [day(year(y), MONTHS.indexOf(m.toLowerCase()) + 1, +d)]))
    // JAN 2026, JAN/26. The law asks for month and year, so 26 is the year.
    .replace(new RegExp(`\\b${name}[\\s.,/'-]*(\\d{4}|\\d{2})\\b`, "gi"), (raw, m, y) => add(raw, [month(year(y), MONTHS.indexOf(m.toLowerCase()) + 1)]))
    .replace(/\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/g, (raw, y, m, d) => add(raw, [day(+y, +m, +d)]))
    .replace(/\b(\d{1,2})\s?([./-])\s?(\d{1,2})\s?\2\s?(20\d{2}|\d{2})\b/g, (raw, a, _, b, y) => add(raw, [day(year(y), +b, +a), day(year(y), +a, +b)]))
    .replace(/\b(\d{1,2})[./-](20\d{2})\b/g, (raw, m, y) => add(raw, [month(+y, +m)]));
  // 07/26 is a month and a year. 05/06 could also be a day and a month.
  rest = rest.replace(/\b(\d{2})[/-](\d{2})\b/g, (raw, a, b) => {
    if (+a > 12 || +b < 20) out.push({ raw, meanings: [], problem: "NO_CLEAR_YEAR" });
    else add(raw, [month(year(b), +a)]);
    return " ".repeat(raw.length);
  });
  return out;
}

const MONEY = /(₹|\brs\b\.?|\binr\b|रु\.?|रुपये)?\s*[:.-]*\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?(?!\d)(\s*\/-)?/gi;
const PER_UNIT = /^\s*(?:\/|per\b|प्रति)\s*\d*\s*(?:g|gm|kg|ml|l|n|unit|piece|pc|ग्राम|ग्रा|मिली)/i;
/** Prices in a text. Phone numbers, percentages and weights are not prices. */
export function readMoney(text) {
  const s = plainDigits(text), out = [];
  for (const m of s.matchAll(MONEY)) {
    const [raw, sign, whole, cents, dash] = m, before = s.slice(0, m.index), after = s.slice(m.index + raw.length);
    if (/[A-Za-z0-9.,]$/.test(before) && !sign) continue; // inside a word or number
    const broken = /^[A-Za-z]/.test(after) && !/^(?:incl|only|per|for)/i.test(after);
    if (/^\s*(?:%|g\b|gm\b|kg\b|ml\b|l\b|months?\b|days?\b)/i.test(after)) continue;
    if (/(?:off|save|discount|छूट)\s*:?\s*$/i.test(before) || /^\s*(?:off|discount|छूट)/i.test(after)) continue;
    if (!sign && !dash && cents === undefined && whole.length > 5) continue;
    out.push({
      raw: raw.trim(),
      paise: broken ? null : +whole.replaceAll(",", "") * 100 + (cents ? +cents.padEnd(2, "0") : 0),
      sign: !!sign || !!dash,
      decimals: cents !== undefined,
      perUnit: PER_UNIT.test(after),
    });
  }
  return out;
}

const UNITS = { g: "g", gm: "g", gms: "g", gram: "g", grams: "g", ग्राम: "g", ग्रा: "g", kg: "kg", kgs: "kg", किग्रा: "kg", किलो: "kg", ml: "ml", मिली: "ml", l: "l", ltr: "l", litre: "l", litres: "l", लीटर: "l", n: "pcs", pcs: "pcs", pieces: "pcs", units: "pcs", u: "pcs" };
const SIZE = new RegExp(`(?:(\\d{1,3})\\s*[x×*]\\s*)?(\\d+(?:\\.\\d+)?)\\s*(${Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|")})(?![A-Za-z\\u0900-\\u097F])`, "gi");
export const readSizes = (text) =>
  [...plainDigits(text).matchAll(SIZE)].map((m) => ({ raw: m[0], value: { packs: m[1] ? +m[1] : 1, size: +m[2], unit: UNITS[m[3].toLowerCase()] } }));

/** Cuts a line into pieces, each starting with its heading (MRP, EXP, …). */
function pieces(text) {
  const marks = [];
  for (const [field, re] of TAGS)
    for (const m of text.matchAll(re)) {
      const from = m.index, to = from + m[0].length;
      if (!marks.some((k) => from < k.to && to > k.from) && !marks.some((k) => k.from === from)) marks.push({ field, from, to });
    }
  marks.sort((a, b) => a.from - b.from);
  return marks.map((m, i) => ({ field: m.field, head: text.slice(m.from, m.to), body: text.slice(m.to, marks[i + 1]?.from ?? text.length) }));
}
const ELSEWHERE = /\b(?:see|refer|printed|as)\b.*\b(?:pack|below|above|bottom|top|cap|side|crimp|neck)\b|देखें/i;

function read(field, body) {
  const one = (value, raw, why = []) => ({ value, raw, why });
  if (field === "mrpPaise" || field === "unitPrice")
    return readMoney(body)
      .filter((m) => m.perUnit === (field === "unitPrice") || (field === "unitPrice" && !m.perUnit))
      .map((m) => {
        if (m.paise === null) return { options: [], raw: m.raw, why: ["LETTERS_IN_NUMBER"] };
        if (m.paise === 0) return { options: [], raw: m.raw, why: ["ZERO_PRICE"] };
        // Readers often take ₹ for a 7, 2 or 1. Without the sign, a person decides.
        if (!m.sign) return { options: [m.paise], raw: m.raw, why: ["NO_RUPEE_SIGN"] };
        return one(m.paise, m.raw, !m.decimals && m.paise >= 10000 ? ["CHECK_DECIMAL_POINT"] : []);
      });
  if (["manufactured", "packedOn", "bestBefore", "expiry"].includes(field))
    return readDates(body).map((d) =>
      d.meanings.length === 1 ? one(d.meanings[0], d.raw) : { options: d.meanings, raw: d.raw, why: [d.problem ?? "DAY_AND_MONTH_UNCLEAR"] },
    );
  if (field === "shelfLife") {
    const m = plainDigits(body).match(/(\d{1,3})\s*(days?|weeks?|months?|years?|महीने|माह|दिन|साल|वर्ष)([^.\n]*)/i);
    if (!m) return [];
    const unit = { दिन: "days", महीने: "months", माह: "months", साल: "years", वर्ष: "years" }[m[2]] ?? m[2].toLowerCase().replace(/s?$/, "s");
    const from = /pack|pkd|पैक/i.test(m[3]) ? "packedOn" : /m(?:f[gd]|anufact)|निर्माण/i.test(m[3]) ? "manufactured" : null;
    return [one({ count: +m[1], unit, from }, m[0].trim(), from ? [] : ["START_NOT_PRINTED"])];
  }
  if (field === "lot") {
    const m = body.match(/^[\s:.\-#]*([A-Za-z0-9][A-Za-z0-9/-]{1,19})/);
    if (!m || !/\d/.test(m[1])) return [];
    return readDates(m[1]).length ? [{ options: [m[1]], raw: m[1], why: ["LOOKS_LIKE_A_DATE"] }] : [one(m[1], m[1])];
  }
  if (field === "packSize") {
    const l = readSizes(body);
    // "80 g + 20 g extra" is not 80 g and not 20 g.
    return l.length === 1 && !/extra|free|\+|मुफ़?्त/i.test(body) ? [one(l[0].value, l[0].raw)] : l.length ? [{ options: l.map((x) => x.value), raw: body.trim(), why: ["SEVERAL_SIZES"] }] : [];
  }
  const text = body.trim();
  return text ? [one(text, text)] : [];
}

/**
 * lines: strings, or { text, confidence } from a text reader (0 to 1).
 * camera: the text was read from a picture. B and 8 or O and 0 look alike, and
 * a batch number has no check digit, so it always has to be compared.
 */
export function parseLabel(input, { minConfidence = 0.8, camera = false } = {}) {
  const lines = (typeof input === "string" ? input.split(/\r?\n/) : input).map((l) => (typeof l === "string" ? { text: l } : l));
  const found = Object.fromEntries(FIELDS.map((f) => [f, []])), warnings = [], elsewhere = new Set();
  const cut = lines.map((l) => pieces(l.text));
  cut.forEach((list, line) =>
    list.forEach((p, i) => {
      let got = read(p.field, p.body).map((g) => ({ ...g, line }));
      if (!got.length && ELSEWHERE.test(p.body)) return elsewhere.add(p.field);
      // "MFD/PKD: 01/26": one value under two headings.
      if (!got.length && list[i + 1]?.field === p.field) return; // the same heading in two languages
      if (!got.length && list[i + 1] && /^[\s/&,.:-]*$/.test(p.body)) {
        got = read(p.field, list[i + 1].body).map((g) => ({ options: g.options ?? [g.value], raw: g.raw, why: ["TWO_HEADINGS"], line }));
      } else if (!got.length && list.length === 1 && !/\S{3}/.test(p.body) && lines[line + 1] && !cut[line + 1].length) {
        // The value may be on the next line. That it belongs here is a guess.
        got = read(p.field, lines[line + 1].text).map((g) => ({ options: g.options ?? [g.value], raw: g.raw, why: ["FROM_NEXT_LINE"], line: line + 1 }));
      }
      for (const g of got) {
        if (camera && p.field === "lot" && g.value !== undefined)
          Object.assign(g, { options: [g.value], value: undefined, why: [...g.why, "COMPARE_LETTERS_AND_DIGITS"] });
        const c = lines[g.line].confidence;
        if (c !== undefined && c < minConfidence) Object.assign(g, { options: g.options ?? [g.value], value: undefined, why: [...g.why, "FAINT_OR_UNCLEAR"] });
      }
      found[p.field].push(...got);
    }),
  );
  const fields = {};
  for (const f of FIELDS) fields[f] = settle(found[f], elsewhere.has(f), lines);
  // A price without the word MRP is shown, never used.
  if (fields.mrpPaise.state === "missing") {
    const loose = lines.flatMap((l, line) => (cut[line].some((p) => p.field === "unitPrice") ? [] : readMoney(l.text).filter((m) => m.sign && !m.perUnit && m.paise).map((m) => ({ options: [m.paise], raw: m.raw, line, why: ["PRICE_WITHOUT_MRP"] }))));
    if (loose.length) fields.mrpPaise = settle(loose, false, lines);
  }
  // A date nobody named is shown, never assigned.
  const loose = lines.flatMap((l, line) => (cut[line].length ? [] : readDates(l.text).filter((d) => d.meanings.length).map((d) => ({ ...d, line }))));
  if (loose.length) warnings.push("DATES_WITHOUT_HEADING");
  // Dates in an impossible order: one of them was misread, but not which.
  for (const start of ["manufactured", "packedOn"])
    for (const end of ["bestBefore", "expiry"]) {
      const a = fields[start].value, b = fields[end].value, n = a && b && Math.min(a.date.length, b.date.length);
      if (n && a.date.slice(0, n) > b.date.slice(0, n)) {
        warnings.push("DATES_IN_WRONG_ORDER");
        for (const f of [start, end]) fields[f] = { ...fields[f], state: "conflict", options: [fields[f].value ?? fields[f].options[0]], value: null, why: ["DATES_IN_WRONG_ORDER"] };
      }
    }
  return {
    schema: SCHEMA,
    requiresReview: true,
    text: lines.map((l) => l.text).join("\n"),
    fields,
    looseDates: loose,
    // Never on a label, or not decided by it.
    purchaseCostPaise: null,
    sellingPricePaise: null,
    quantity: null,
    warnings: [...new Set(warnings)],
  };
}
function settle(list, elsewhere, lines) {
  const empty = { value: null, options: [], raw: null, line: null };
  if (!list.length) return { state: "missing", ...empty, why: elsewhere ? ["PRINTED_ELSEWHERE_ON_PACK"] : [] };
  const sure = list.filter((g) => g.value !== undefined), key = (v) => JSON.stringify(v);
  const options = [...new Map(list.flatMap((g) => g.options ?? [g.value]).map((v) => [key(v), v])).values()];
  const why = [...new Set(list.flatMap((g) => g.why))], first = { raw: list.map((g) => g.raw).join(" | "), line: list[0].line, text: lines[list[0].line].text };
  if (options.length === 1 && sure.length === list.length) return { state: "read", value: options[0], options: [], ...first, why };
  if (new Set(sure.map((g) => key(g.value))).size > 1) return { state: "conflict", value: null, options, ...first, why: [...why, "DIFFERENT_VALUES_PRINTED"] };
  return { state: "unsure", value: null, options, ...first, why };
}
