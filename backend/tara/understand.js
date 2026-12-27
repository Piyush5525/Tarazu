// From words to a small, checked question. No figures are touched here and
// nothing here can write. Text is data: it is matched, never executed.
import { addDays, between, dayOf, isDay, monthEnd, monthStart, period, weekday } from "../shop/time.js";
import { ALSO, GOODS, GROUPS, LEXICON, LOOSE, MONTHS, NUMBERS, PHRASES, WEEKDAYS, clean, distance, loose, slips } from "./words.js";

export const METRICS = ["soldList", "bills", "bought", "buyers", "sales", "itemSales", "collections", "refunds", "creditGiven", "outstanding", "repaid", "profit", "top", "slow", "dead", "stockouts", "stock", "shelf", "expiry", "waste", "forecastToday", "forecastShop", "forecastItem", "reorder", "reorderWhy", "daysLeft", "runout", "report"];
const PERIODS = /^(today|yesterday|thisWeek|lastWeek|thisMonth|lastMonth|last([1-9]|[1-9]\d|[12]\d\d|3[0-5]\d))$/;

/** The only shape an answer is ever computed from. Also the gate for proposals from an online helper. */
export function checkQuery(q) {
  const allowed = { v: 1, metric: 1, period: 1, compare: 1, products: 1, group: 1, way: 1, basis: 1, days: 1, customerId: 1, customers: 1, aim: 1, report: 1, part: 1 };
  if (!q || typeof q !== "object" || Array.isArray(q)) return "not an object";
  for (const k of Object.keys(q)) if (!allowed[k]) return "unknown field " + k;
  if (q.v !== 1 || !METRICS.includes(q.metric)) return "metric";
  const per = (p) => (typeof p === "string" ? PERIODS.test(p) : p && Object.keys(p).length === 2 && isDay(p.from) && isDay(p.to) && p.from <= p.to);
  if (q.period != null && !per(q.period)) return "period";
  if (q.compare != null && q.compare !== true && !per(q.compare)) return "compare";
  if (q.products != null && !(Array.isArray(q.products) && q.products.length && q.products.length <= 500 && q.products.every((p) => typeof p === "string"))) return "products";
  if (q.customers != null && !(Array.isArray(q.customers) && q.customers.length > 1 && q.customers.length <= 20 && q.customers.every((p) => typeof p === "string"))) return "customers";
  if (q.aim != null && q.aim !== "profit") return "aim";
  if (q.way != null && !["cash", "upi"].includes(q.way)) return "way";
  if (q.basis != null && !["units", "money", "profit"].includes(q.basis)) return "basis";
  if (q.days != null && !(Number.isInteger(q.days) && q.days >= 1 && q.days <= 90)) return "days";
  if (q.report != null && !["week", "month"].includes(q.report)) return "report";
  if (q.part != null && !["out", "low", "past"].includes(q.part)) return "part";
  for (const k of ["group", "customerId"]) if (q[k] != null && typeof q[k] !== "string") return k;
  return null;
}

/** en, hi (Devanagari), hg (Roman Hindi and Hinglish), bn */
export function languageOf(text, fallback = "en") {
  const n = (re) => (text.match(re) ?? []).length, dev = n(/[\u0900-\u097f]/g), ben = n(/[\u0980-\u09ff]/g), rom = n(/[a-z]/gi);
  if (ben > dev && ben) return "bn";
  if (dev) { const w = clean(text).split(" "), d = w.filter((x) => /[\u0900-\u097f]/.test(x)).length, l = w.filter((x) => /[a-z]/.test(x)).length; if (d >= l) return "hi"; if (w.some((x) => HINDI.has(x))) return "hg"; }
  const words = clean(text).split(" ").filter((w) => !["is", "do", "to", "the", "me", "so", "main", "hum"].includes(w)), hindi = words.filter((w) => HINDI.has(w)).length, english = words.filter((w) => ENGLISH.has(w)).length;
  if (hindi && hindi >= english * 0.5) return "hg";
  return english ? "en" : fallback;
}
const HINDI = new Set("aaj aj kal kl parso kitna kitni kitne ktna kitny kya kyaa ka ki ke ko mein tak ab abhi hai hain hui hua hue hoga hogi honge thi tha raha rahi rahe bika biki bikri bikega bikegi maal samaan mera meri mere mujhe kaunsa kaunsi konsa sabse zyada jyada bacha bache bachi udhaar udhar munafa wapas chahiye mangwana hafte hafta mahine mahina pichhle pichle agle is iss din aaya aayi mila batao bata dikhao kyun kyon nahi khatam aur sirf wala wali kab becha diya se liye khata baki baaki jod likh do paas karo karna kar hatao hata jodo badlo badal banao bana likho wapas nahi mangwani mangwau lagbhag kyu kyoon kiski kiska kisko kis nikal gayi gaya gaye ho chalega chalegi bikta bikti bechna becha bech sabhi saman cheez koi kuch purana naya dukaan mila mili aana jana nahin bilkul bohot bahut thoda matlab phir pehle baad subah shaam raat rupaye paise paisa grahak galla galle kamai kamaya".split(" "));
const ENGLISH = new Set("how much many what which is are did do does i my the of sold sell today yesterday tomorrow this last next week month and only why show tell have has left will still already better anything nobody who whose pending good should was were it expected earned made give gave received products items stock in on for compare".split(" ").filter((w) => !["is", "do"].includes(w)));

/** Small words worth recognising with a slip. Any other odd word is asked about, not skipped. */
const CORE = new Set("kitna kitni kitne much many what maal samaan saman cheez mera mere mujhe dukaan chahiye packet product products items total कितना कितनी कितने सामान चाहिए दुकान पैकेट".split(" ").map(clean));
const SOUND = { क: "k", ख: "k", ग: "g", घ: "g", च: "c", छ: "c", ज: "j", झ: "j", ट: "t", ठ: "t", ड: "d", ढ: "d", ण: "n", त: "t", थ: "t", द: "d", ध: "d", न: "n", प: "p", फ: "f", ब: "b", भ: "b", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "s", ष: "s", स: "s", ह: "h", "ं": "n" };
/** The consonants of a name, alike for both scripts. */
const bones = (w) => (/[a-z]/.test(w) ? w.replace(/ph/g, "f").replace(/([kgcjtdpbs])h/g, "$1").replace(/w/g, "v").replace(/z/g, "j").replace(/[aeiou]/g, "") : [...w].map((c) => SOUND[c] ?? "").join("")).replace(/(.)\1+/g, "$1");
const FIRM = new Set(["महीना", "महीने", "better", "worse", "than", "money", "lena", "business", "most", "best", "waste"]); // too close to names of goods
function mark(text) {
  const words = clean(text).split(" ").filter(Boolean), out = [];
  for (let i = 0; i < words.length; ) {
    const p = PHRASES.find(([p]) => p.every((w, k) => words[i + k] === w));
    if (p) { out.push({ w: words.slice(i, i + p[0].length).join(" "), tags: p[1] ? [p[1]] : [], phrase: true }); i += p[0].length; continue; }
    out.push({ w: words[i] }); i++;
  }
  return out;
}

/** Finds products by name. Never picks one silently when several fit. */
export function findProducts(tokens, products) {
  const spec = products.map((p) => ({ p, names: [...new Set([p.name, p.nameHi, ...(p.aliases ?? [])].filter(Boolean).map(clean))], words: new Set(clean([p.name, p.nameHi, p.brand, p.variant].filter(Boolean).join(" ")).split(" ")) }));
  const text = tokens.map((t) => t.w), found = [];
  const used = new Set();
  for (let len = Math.min(5, text.length); len >= 1; len--)
    for (let i = 0; i + len <= text.length; i++) {
      const at = Array.from({ length: len }, (_, k) => i + k);
      if (at.some((k) => used.has(k) || (tokens[k].phrase && !tokens[k].tags.length && len === 1))) continue;
      const said = at.map((k) => text[k]).join(" "), tight = said.replaceAll(" ", "");
      if (len === 1 && /^(aata|आटा)$/.test(said) && /^(hai|h|tha|he)$/.test(text[i + 1] ?? "") && said === "aata") continue; // "paisa aata hai" is not flour
      if (len === 1 && (/^\d/.test(said) || said.length < 3)) continue;
      // An ordinary word is never bent into a product name.
      const plain = at.every((k) => LEXICON.has(text[k]) || NUMBERS.has(text[k]) || MONTHS.has(text[k]) || GROUPS.has(text[k]) || tokens[k].phrase);
      let hits = spec.filter((s) => s.names.some((n) => n === said || n.replaceAll(" ", "") === tight)), exact = true;
      if (!hits.length && !plain && tight.length >= 4) {
        exact = false;
        let best = slips(tight) + 1;
        // Numbers and ordinary words inside the span have to be right: 500 is no slip of 250.
        const fixed = at.map((k) => text[k]).filter((w) => /^\d/.test(w) || LEXICON.has(w));
        for (const s of spec) for (const n of s.names) { if (!fixed.every((w) => n.split(" ").includes(w)) || GOODS.has(tight) || (tight.length < 6 && n[0] !== tight[0])) continue; const d = distance(tight, n.replaceAll(" ", ""), slips(tight)); if (d < best) { best = d; hits = [s]; } else if (d === best && d <= slips(tight) && !hits.includes(s)) hits.push(s); }
      }
      if (!hits.length) continue;
      at.forEach((k) => used.add(k));
      found.push({ said, exact, hits: hits.map((s) => s.p.id), at });
    }
  if (!found.length) return { mentions: 0, ids: [], used };
  const groups = found.map((f) => {
    // "red bull" also fits "Red Bull Sugarfree": every product whose name holds all said words is a candidate.
    const whole = spec.filter((s) => f.hits.includes(s.p.id) && clean(s.p.name) === f.said);
    if (whole.length === 1) return [whole[0].p.id];
    const wide = spec.filter((s) => f.hits.includes(s.p.id) || (f.exact && f.said.length >= (/[a-z]/.test(f.said) ? 4 : 3) && f.said.split(" ").every((w) => s.words.has(w)) && f.hits.some((h) => { const p = spec.find((x) => x.p.id === h).p; return [p.name, p.nameHi].some((n) => n && clean(n).startsWith(f.said)); })));
    return wide.map((s) => s.p.id);
  });
  return { mentions: groups.length, groups, said: found.map((f) => f.said), ids: groups[0], used };
}
const UNIT = { ml: ["ml", 1], g: ["g", 1], gm: ["g", 1], gram: ["g", 1], grams: ["g", 1], gms: ["g", 1], ग्राम: ["g", 1], kg: ["g", 1000], kilo: ["g", 1000], किलो: ["g", 1000], l: ["ml", 1000], litre: ["ml", 1000], liter: ["ml", 1000], ltr: ["ml", 1000], लीटर: ["ml", 1000], मिली: ["ml", 1], एमएल: ["ml", 1] };
const sizeOf = (p) => (p.packSize ? [UNIT[p.packUnit][0], p.packSize * UNIT[p.packUnit][1]] : null);

function dates(tokens, now, clock, ask) {
  const today = dayOf(now, clock), found = [], year = +today.slice(0, 4), tag = (i, t) => tokens[i]?.tags?.includes(t), n = (i) => tokens[i]?.n, has = (t) => tokens.some((x) => x.tags?.includes(t));
  const put = (i, len, v) => { found.push({ i, ...v }); for (let k = i; k < i + len; k++) tokens[k].date = true; };
  const make = (d, m, y) => { let v = `${y ?? year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; if (!isDay(v)) return null; if (!y && v > today) v = `${year - 1}${v.slice(4)}`; return isDay(v) ? v : null; };
  const FORWARD = ["forecastToday", "forecastShop", "forecastItem", "reorder"], said = has("PAST") || has("FUTURE") || has("FSALE") || has("ORDER");
  // "aur kal?" after a question about the past means yesterday; the answer names the date.
  const back = has("PAST") || has("DEAD") || (!said && ask.last && !FORWARD.includes(ask.last)), ahead = has("FUTURE") || has("FSALE") || has("ORDER") || (!said && FORWARD.includes(ask.last));
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i].w, iso = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(w), dm = /^(\d\d?)[/.-](\d\d?)(?:[/.-](\d{4}|\d\d))?$/.exec(w), two = (y) => (y ? (y.length === 2 ? 2000 + +y : +y) : null);
    if (tokens[i].date) continue;
    if (iso || dm) { const d = iso ? make(+iso[3], +iso[2], +iso[1]) : make(+dm[1], +dm[2], two(dm[3])); if (!d) return { bad: w }; put(i, 1, { day: d }); continue; }
    if (n(i) && MONTHS.has(tokens[i + 1]?.w)) { const y = n(i + 2) > 2000 ? n(i + 2) : null, d = make(n(i), MONTHS.get(tokens[i + 1].w), y); if (!d) return { bad: w + " " + tokens[i + 1].w }; put(i, y ? 3 : 2, { day: d }); continue; }
    if (MONTHS.has(w) && !(w === "may" && !n(i + 1))) {
      if (n(i + 1) && n(i + 1) <= 31) { const d = make(n(i + 1), MONTHS.get(w), n(i + 2) > 2000 ? n(i + 2) : null); if (!d) return { bad: w + " " + tokens[i + 1].w }; put(i, 2, { day: d }); continue; }
      if (n(i + 1) > 31 && n(i + 1) < 2000) return { bad: w + " " + n(i + 1) };
      let f = `${n(i + 1) > 2000 ? n(i + 1) : year}-${String(MONTHS.get(w)).padStart(2, "0")}-01`; if (f > today) f = year - 1 + f.slice(4);
      put(i, n(i + 1) > 2000 ? 2 : 1, { from: f, to: monthEnd(f) < today ? monthEnd(f) : today }); continue;
    }
    if (WEEKDAYS.has(w)) { let d = addDays(today, -((weekday(today) - WEEKDAYS.get(w) + 7) % 7)); if (d === today && tag(i - 1, "LAST")) d = addDays(d, -7); if (tag(i - 1, "LAST")) tokens[i - 1].date = true; put(i, 1, { day: d }); continue; }
    if (tag(i, "TODAY")) { put(i, 1, { name: "today" }); continue; }
    if (tag(i, "YESTERDAY")) { put(i, 1, { name: "yesterday" }); continue; }
    if (tag(i, "TOMORROW")) { put(i, 1, { next: 1, tomorrow: true }); continue; }
    if (tag(i, "PARSO_PAST")) { put(i, 1, { day: addDays(today, -2) }); continue; }
    if (tag(i, "PARSO_NEXT")) { put(i, 1, { next: 2 }); continue; }
    if (tag(i, "KAL") || tag(i, "PARSO")) {
      const k = tag(i, "KAL") ? 1 : 2;
      if (back && !ahead) put(i, 1, k === 1 ? { name: "yesterday" } : { day: addDays(today, -2) });
      else if (ahead && !back) put(i, 1, { next: k, tomorrow: k === 1 });
      else { put(i, 1, { kal: true }); ask.kal = true; }
      continue;
    }
    const unit = (j) => (tag(j, "WEEK") ? "Week" : tag(j, "MONTH") ? "Month" : tag(j, "DAY") ? "Day" : null), len = { Day: 1, Week: 7, Month: 30 };
    const dir = tag(i, "LAST") ? "last" : tag(i, "NEXT") ? "next" : tag(i, "THIS") ? "this" : null;
    if (dir) {
      const j = n(i + 1) ? i + 2 : i + 1, u = unit(j);
      if (u) {
        const c = n(i + 1) ? n(i + 1) * len[u] : null;
        if (c !== null && (c < 1 || c > 359)) return { bad: tokens[i + 1].w + " " + tokens[j].w };
        if (dir === "next") put(i, j - i + 1, { next: c ?? len[u], span: true });
        else if (dir === "last") put(i, j - i + 1, c ? { name: "last" + c } : { name: u === "Day" ? "yesterday" : "last" + u });
        else if (u !== "Day") put(i, j - i + 1, { name: "this" + u }); else put(i, j - i + 1, { name: "today" });
        continue;
      }
    }
    if (n(i) && unit(i + 1)) { // "7 days": which way depends on the rest
      const c = n(i) * len[unit(i + 1)];
      if (c > 359) return { bad: w + " " + tokens[i + 1].w };
      put(i, 2, { count: c }); continue;
    }
    if (tag(i, "WEEK")) put(i, 1, { name: "thisWeek", weak: true }); else if (tag(i, "MONTH")) put(i, 1, { name: "thisMonth", weak: true });
  }
  // "1 to 10 december", "from 5 dec to 9 dec"
  const days = found.filter((f) => f.day);
  if (days.length === 1) {
    const j = days[0].i, back2 = n(j - 2) && ["to", "se", "till", "से", "tak", "-", "and", "aur", "और", "until"].includes(tokens[j - 1]?.w) ? n(j - 2) : null;
    if (back2 && back2 <= 31) { const d = days[0].day.slice(0, 8) + String(back2).padStart(2, "0"); if (!isDay(d) || d > days[0].day) return { bad: back2 + " – " + days[0].day }; tokens[j - 2].date = true; Object.assign(days[0], { from: d, to: days[0].day, day: undefined }); }
  } else if (days.length === 2 && !has("COMPARE")) {
    const [a, b] = days.map((d) => d.day);
    if (tokens.some((t) => t.tags?.includes("FAST"))) return { list: found };
    if (a > b) return { bad: a + " – " + b };
    return { list: [...found.filter((f) => !f.day), { i: days[0].i, from: a, to: b }] };
  }
  return { list: found };
}
const asPeriod = (d) => d.name ?? (d.day ? { from: d.day, to: d.day } : d.from ? { from: d.from, to: d.to } : null);
export const rangeOf = (p, now, clock) => (typeof p === "string" ? period(p, now, clock) : between(p.from, p.to, now, clock));

/**
 * -> { kind: "query", query } | { kind: "ask", ask, ... } | { kind: "refuse" | "hello" | "help" | "thanks" | "unknown", ... }
 * `last` is the previous checked question of the same shop, person and minutes.
 */
export function understand(text, { view, now, clock, last = null }) {
  if (typeof text !== "string" || !clean(text)) return { kind: "unknown", why: "EMPTY" };
  if (text.length > 400) return { kind: "unknown", why: "TOO_LONG" };
  let tokens = mark(text);
  const goods = findProducts(tokens, view.products), T = new Set(), unknown = [];
  let group = null, customer = null;
  const customers = [], meet = (id) => { customer = id; if (!customers.includes(id)) customers.push(id); };
  tokens.forEach((t, i) => {
    if (t.tags?.[0] === "colddrink") { group = "cold drink"; t.tags = []; return; }
    if (/^\d+(\.\d+)?$/.test(t.w)) t.n = +t.w; else if (NUMBERS.has(t.w)) t.n = NUMBERS.get(t.w);
    if (goods.used.has(i)) { t.product = true; t.tags = []; return; }
    if (t.tags) return;
    if (GROUPS.has(t.w)) { group = GROUPS.get(t.w); t.tags = []; return; }
    if (t.w === "cold" && ["drink", "drinks"].includes(tokens[i + 1]?.w)) { group = "cold drink"; t.tags = tokens[i + 1].tags = []; return; }
    if (LEXICON.has(t.w)) { t.tags = ALSO.get(t.w) ?? (LEXICON.get(t.w) ? [LEXICON.get(t.w)] : []); return; }
    if (t.n || MONTHS.has(t.w) || WEEKDAYS.has(t.w) || /^\d/.test(t.w) || UNIT[t.w]) { t.tags = []; return; }
    const who = view.dues?.find((d) => { const n = clean(d.name).split(" ")[0]; return n === t.w || n + "s" === t.w || (n.length > 3 && loose(n) === loose(t.w)); });
    if (who) { meet(who.customerId); t.tags = []; return; }
    // the same word, spelt as it sounds
    const same = !GOODS.has(t.w) && LOOSE.get(loose(t.w));
    if (same?.[0]) { t.fixed = same[0]; t.tags = ALSO.get(same[0]) ?? (same[1] ? [same[1]] : []); return; }
    // one slip in a known word
    let best = slips(t.w) + 1, hit = null;
    if (!GOODS.has(t.w)) for (const [w, tag] of LEXICON) { if (w.length < 4 || (tag === "" && !CORE.has(w)) || w[0] !== t.w[0] || FIRM.has(w) || tag === "WRITE") continue; const d = distance(t.w, w, slips(t.w)); if (d < best) { best = d; hit = [w, tag]; } else if (d === best && hit && hit[1] !== tag && hit[1] === "") hit = [w, tag]; }
    for (const [w, c] of GROUPS) { const d = distance(t.w, w, slips(t.w)); if (w.length >= 5 && d < best) { best = d; hit = [w, null, c]; } }
    if (hit) { t.fixed = hit[0]; if (hit[2]) { group = hit[2]; t.tags = []; } else t.tags = ALSO.get(hit[0]) ?? (hit[1] ? [hit[1]] : []); return; }
    // a customer's name in the other script: मीना, Meena
    if (/[\u0900-\u097f]/.test(t.w)) { const same = view.dues?.filter((d) => bones(clean(d.name).split(" ")[0]) === bones(t.w)) ?? []; if (same.length === 1 && (bones(t.w).length > 1 || (/^[आअ].*ा$/.test(t.w) && /^a.*a$/.test(clean(same[0].name).split(" ")[0])))) { meet(same[0].customerId); t.tags = []; return; } }
    t.tags = [];
    unknown.push(t.w);
  });
  for (const t of tokens) for (const g of t.tags) T.add(g);
  const has = (...a) => a.some((x) => T.has(x)), ask = { last: tokens.length <= 5 ? last?.metric : null };

  if (has("SLOWSALE")) { T.add("SLOW"); T.add("SALE"); }

  // ---- changes to the books are refused before anything is looked up
  const tells = has("TELL"), question = has("WHICH", "WHY") || /\b(how|what|kitn|kya|kaun|should|chahiye)|कितन|क्या|कौन|চাহ|কত/.test(clean(text)), first = tokens.find((t) => t.tags.length || t.product)?.tags ?? [];
  const givesOrder = tokens.some((t, i) => i > 0 && t.tags.includes("GIVE_ME") && !/^(you|i|we|they|does)$/.test(tokens[i + 1]?.w ?? "")) && !tells, please = /\bka?r (do|lo|dena|dijiye|dijie)\b|(^| )kro( |$)|कर (दो|लो|देना|दीजिए)|(^| )(karo|kijiye|करो|कीजिए)( |$)/.test(clean(text));
  // "what should I order to earn more": advice, not an order
  const advice = has("ORDER") && has("PROFIT", "EARN") && !has("PAST") && !please && !has("PRICE") && /(^| )(what|which|kya|kaunsa|kaunsi|konsa|konsi|kaun|क्या|कौन|कौनसा|कौनसी)( |$)/.test(clean(text)) && !/\b(place|for me)\b/.test(clean(text));
  if (!advice && has("WRITE") && (givesOrder || please || !question || first[0] === "WRITE")) return { kind: "refuse", what: has("BILL") ? "bill" : has("PRICE") ? "price" : has("CREDIT", "CASH", "UPI", "REPAY", "DUE", "MONEY") || customer ? "money" : has("ORDER") ? "order" : "stock" };
  if (!advice && has("ORDER") && ((please && !/(^| )(kya|kitn|क्या|कितन)/.test(clean(text))) || (givesOrder && !question) || (first[0] === "ORDER" && !question && !(customer && /\S .*(purchases?|kharid\S*|खरीद\S*)( |$)/.test(clean(text))) && !has("WHY") && !/suggest|list/.test(clean(text))) || /\b(place|for me)\b/.test(clean(text))) && !tells) return { kind: "refuse", what: "order" };
  if (has("BILL") && (givesOrder || please || (/\b(make|banao|bana)\b/.test(clean(text)) && !question))) return { kind: "refuse", what: "bill" };
  if (please && !question && !tells && (has("STOCK") || goods.mentions) && !has("PRICE", "SALE", "REPORT")) return { kind: "refuse", what: "stock" };
  if (please && !question && !tells && has("REPAY", "CREDIT", "DUE")) return { kind: "refuse", what: "money" };
  if (has("PRICE") && (please || givesOrder) && !question) return { kind: "refuse", what: "price" };
  // "discard 5 milk", "phenk do": an order. "What did we discard?" is a question.
  if (has("WASTE") && !question && !tells && (givesOrder || /^(please )?(discard|write off|throw away|throw out|dump)( |$)/.test(clean(text)))) return { kind: "refuse", what: "stock" };
  if (!question && ((has("SALE") && please && !has("COMPARE")) || (givesOrder && /(^| )(bech|becho|sell|बेच|बेचो)( |$)/.test(clean(text))))) return { kind: "refuse", what: "bill" };

  // ---- sizes: "250 ml", "70 wala"
  let size = null;
  tokens.forEach((t, i) => { if (t.n && UNIT[tokens[i + 1]?.w]) { const u = UNIT[tokens[i + 1].w]; size = [u[0], t.n * u[1]]; t.size = tokens[i + 1].size = true; } else if (t.n && goods.mentions && ["wala", "wali", "wale", "waala", "waali", "वाला", "वाली", "वाले"].includes(tokens[i + 1]?.w)) { size = [null, t.n]; t.size = true; } });
  const d = dates(tokens.map((t) => (t.size ? { ...t, n: undefined } : t)), now, clock, ask);
  if (d.bad) return { kind: "ask", ask: "BAD_DATE", said: d.bad };

  let ids = goods.mentions ? goods.ids : null;
  if (goods.mentions > 1) { const flat = [...new Set(goods.groups.flat())]; const common = goods.groups.reduce((a, b) => a.filter((x) => b.includes(x))); ids = common.length ? common : flat; if (!common.length) ask.two = true; }
  if (ids && size) {
    const fit = ids.filter((id) => { const s = sizeOf(view.products.find((p) => p.id === id)); return s && (size[0] === null ? s[1] === size[1] || view.products.find((p) => p.id === id).packSize === size[1] : s[0] === size[0] && s[1] === size[1]); });
    if (!fit.length) return { kind: "ask", ask: "NO_SUCH_SIZE", products: ids, said: goods.said[0] };
    ids = fit;
  }
  if (ids?.length > 1) { // words of the exact name: flavour, colour
    const extra = tokens.filter((t, i) => !goods.used.has(i)).map((t) => t.w), score = ids.map((id) => { const words = clean(view.products.find((p) => p.id === id).name).split(" "); return extra.filter((w) => w.length > 2 && !/^\d/.test(w) && words.includes(w)).length; }), top = Math.max(...score);
    if (top > 0) { ids = ids.filter((_, i) => score[i] === top); }
  }
  const nameWords = new Set(view.products.filter((p) => ids?.includes(p.id)).flatMap((p) => clean(p.name).split(" "))), strange = unknown.filter((w) => !nameWords.has(w));

  // ---- which period
  let list = d.list, main = null, cmp = null, next = null, count = null;
  if (list.some((x) => !x.weak)) list = list.filter((x) => !x.weak);
  for (const x of list) { if (x.next) next ??= x; else if (x.count) count ??= x.count; }
  const past = list.filter((x) => asPeriod(x)), uniq = past.filter((x, i) => past.findIndex((y) => JSON.stringify(asPeriod(y)) === JSON.stringify(asPeriod(x))) === i);
  const versus = has("COMPARE") || (uniq.length > 1 && has("FAST", "LOW", "SLOW") && !has("WHICH"));
  if (uniq.length > 1 && versus) { const run = uniq.find((x) => /^(this|today)/.test(x.name ?? "")) ?? uniq[0]; main = asPeriod(run); cmp = asPeriod(uniq.find((x) => x !== run)); }
  else if (uniq.length > 1) ask.dates = uniq.map(asPeriod);
  else if (uniq.length) main = asPeriod(uniq[0]);
  if (has("COMPARE") && !cmp && !/(^| )(better|worse|behtar|बेहतर)( |$)/.test(clean(text))) cmp = true;

  // "since 1 December", and "november se" when asking what has not sold: up to today
  if (main?.from && (/(^| )since( |$)/.test(clean(text)) || (/(^| )(se|से)( |$)/.test(clean(text)) && has("DEAD", "SOFAR") && past.length === 1 && main.to <= dayOf(now, clock)))) main = { from: main.from, to: dayOf(now, clock) };

  // ---- what is asked
  let sale = has("SALE", "FSALE", "BEST") || (has("CHALTA") && has("FAST", "SLOW", "LOW"));
  const future = has("FUTURE", "FSALE") || !!next, q = { v: 1, metric: null }, way = has("CASH") !== has("UPI") ? (has("CASH") ? "cash" : "upi") : null;
  // Six different things about goods that do not move. "Not sold" is a fact about
  // sales and never becomes waste; waste is only what someone wrote off.
  const said = clean(text), still = /(^| )(still|abhi bhi|ab bhi|अभी भी|अब भी)( |$)/.test(said);
  const goodsWord = !!ids || !!group || has("WHICH") || /(^| )(items?|products?|goods|things?|anything|stock|maal|mal|samaan|saman|saamaan|cheez\S*|jo|kuch|माल|सामान|चीज\S*|जो|कुछ)( |$)/.test(said), soldWord = /(^| )(sold|sell|sells|selling|bik\S*|bech\S*|बिक|बिक[ातीते]\S*|बेच\S*)( |$)/.test(said);
  const noBuyer = /(^| )(nobody|no one|koi nahi|कोई नहीं)( |$).*(bought|buys?|buying|purchased?|kharid\S*|khareed\S*|खरीद\S*)( |$)|(^| )(not|hasnt|havent|isnt|arent)( |$).*(bought|purchased)( |$)/.test(said);
  const unsold = has("DEAD") || (has("NOT") && sale && !future && !has("CASH", "UPI", "COLLECT", "CREDIT", "DUE", "REPAY", "PROFIT", "EARN", "DISCOUNT", "REFUND") && (soldWord || goodsWord))
    || noBuyer
    || (!ids && has("WHICH") && /(^| )(din|dino|dinon|hafte|hafton|mahine|mahino|mahinon|दिन|दिनों|हफ्ते|हफ्तों|महीने|महीनों|kab|कब) (se|से) (\S+ )?(pad[aei]|rakh[aei]|पड[ाेी]|पड़[ाेी]|रख[ाेी])( |$)/.test(said));
  const rotting = has("ROT") && /(^| )(rotting|(sad|sada|kharab|सड|सड़|खराब)( ho)? (rah[aei])|(सड|सड़|खराब)( हो)? रह[ाेी]|(sad|kharab)( ho)? rah[aei])( |$)/.test(said);
  const wasOut = has("OUT") && !future && !has("RUNOUT", "ORDER", "DELIVERY") && !sale && ((main && main !== "today") || count || /(khatam|khatm|khali|stock|available) (tha|the|thi|hua tha)( |$)|(^| )(था|थे|थी|was|were)( |$)/.test(said)); // English "the" is not Hindi "the"
  if (cmp && cmp !== true) for (const t of ["FAST", "LOW", "SLOW"]) T.delete(t); // "more than last month" is not "sold most"
  const pick = (metric, more) => Object.assign(q, { metric }, more);
  const ORDERING = ["reorder", "reorderWhy", "daysLeft", "runout"], many = has("WHICH") || !ids;
  if (/(^| )(which days?|what days?|kis din|kaunse din|किस दिन|कौनसे दिन|कौन से दिन)( |$)/.test(said)) return { kind: "unknown", why: "NOT_SUPPORTED", what: "which day" };
  if (/(khatam|khatm|finished|खत्म|empty) (nahi|nahin|नहीं)( |$)|(^| )not (yet )?(finished|empty|out of stock)( |$)/.test(said)) return { kind: "unknown", why: "NOT_SUPPORTED", what: "the opposite" };
  const unpaid = has("NOT") && has("REPAY", "PAID") && (has("CREDIT", "DUE") || /(^| )(who|kisne|kis kis ne|किसने|kaun|कौन)( |$)/.test(said));
  // "daal" is "put" only in an order, and those were refused above. In a question it is lentils.
  strange.push(...tokens.filter((t) => t.tags.includes("WRITE") && /^daa?l$/.test(t.w)).map((t) => t.w));
  // ---- customers: how many bills, who bought, what one of them bought
  const no = (what) => ({ kind: "unknown", why: "NOT_SUPPORTED", what });
  if (has("OUTSIDE")) { if (!ids && !group && !customer && !has("SALE", "FSALE", "STOCK", "ORDER", "PROFIT", "EARN", "CASH", "UPI", "DUE", "CREDIT", "REPAY", "EXPIRY", "WASTE", "REPORT", "REFUND")) return { kind: "unknown", why: "OUTSIDE" }; strange.push(...tokens.filter((t) => t.tags.includes("OUTSIDE")).map((t) => t.w)); }
  const money = has("DUE", "CREDIT", "REPAY", "PAID", "CASH", "UPI", "REFUND", "PROFIT", "EARN", "MONEY"), buyVerb = has("BOUGHT") || /(^| )(buy|buying|purchase|purchasing|kharid\S*|khareed\S*|खरीद\S*)( |$)/.test(said);
  const heads = /(^| )(how many|number of|count of|total|kitne|kitni|ktne|kitney|कितने|कितनी) (\S+ )?(customers?|visitors?|people|grah?ak\S*|log|logo|logon|bills?|ग्राहक\S*|लोग|लोगों|बिल)( |$)|(^| )(customers?|visitors?|grahak\S*|bills?|ग्राहक\S*|बिल) (count|number|kitne|कितने)( |$)|(^| )footfall( |$)/.test(said);
  const buyer = /(^| )(who|kisne|kis kis ne|kis ne|किसने|किस ने|which (customers?|person)|kis grahak|किस ग्राहक|kaun(?! s[aie])|kon(?! s[aie])|कौन(?! स[ािे]))( |$)/.test(said);
  if (heads && !money && !customer) {
    if (future || has("NOT", "WHY") || /(^| )(new|naye|nayi|regular|repeat|नए|नये)( |$)/.test(said)) return no("customers");
    pick("bills");
  } else if (customer && !has("WHY", "REPORT") && !unpaid) {
    const owing = has("DUE", "CREDIT"), took = /(^| )(took|taken|liya|liye|li|le (gaya|gayi|gaye)|लिया|लिए|ली|ले (गया|गई|गए))( |$)/.test(said), buys = buyVerb || sale || (took && !owing);
    const gaveBack = has("REFUND") && /(^| )(ne|ने) (\S+ ){0,3}(wapas|vapas|वापस)( |$)/.test(said) && !/(^| )(samaan|saman|maal|kya|सामान|माल|क्या)( |$)/.test(said) && !ids; // money, unless goods are named
    if (future && !owing) return no("customers");
    if (!owing && (has("PROFIT", "EARN", "WASTE", "EXPIRY", "PRICE") || (has("REFUND") && !gaveBack))) return no("customers");
    if (buys && (has("NOT") || has("CREDIT"))) return no("customers");
    if (customers.length > 1) { if (owing) pick("outstanding", { customers }); else if (has("REPAY", "PAID", "COLLECT", "GAVE")) return no("customers"); else if (buys || has("FAST", "BEST")) pick("buyers", { customers }); else pick("outstanding", { customers }); }
    else if (buys && !has("DUE", "REPAY")) pick("bought", { customerId: customer });
    else if (!owing && (has("REPAY", "PAID", "COLLECT", "GAVE") || gaveBack)) pick(has("GAVE") && !has("REPAY", "PAID", "MONEY") && /(^| )(ko|को)( |$)/.test(said) ? "bought" : "repaid", { customerId: customer });
    else if (!owing && !buys && last?.customerId && ["bought", "repaid"].includes(last.metric) && tokens.length <= 4) pick(last.metric, { customerId: customer, period: last.period });
    else pick("outstanding", { customerId: customer });
  } else if (!money && !future && ((buyer && has("BOUGHT")) || (has("CUSTOMER") && (has("FAST", "BEST") || /(^| )(top|best|biggest|sabse (accha|achha|acha|bada)|सबसे (अच्छा|बडा))( |$)/.test(said)) && !ids && !/(^| )(what|kya|क्या)( |$)|products?|items?|samaan|maal/.test(said)))) {
    if (has("NOT") && has("CUSTOMER")) return no("customers");
    if (!noBuyer && !has("DEAD")) pick("buyers");
  } else if (!noBuyer && !has("DEAD") && (has("BOUGHT") || (buyVerb && /(^| )(did|have)( |$)/.test(said) && !/(^| )(should|need|to)( |$)/.test(said))) && /(^| )(i|we|maine|humne|hamne|mene|मैंने|हमने)( |$)/.test(said)) return no("receipts");
  const custom = !!q.metric;
  // "what did customers buy today" asks what was sold
  if (!custom && !future && !unsold && buyVerb && (has("BOUGHT") || (has("CUSTOMER") && (has("PAST", "FAST") || /(^| )(do|does)( |$)/.test(said))))) { sale = true; T.delete("ORDER"); }
  const listed = sale && !cmp && !ids && !future && !has("TOTAL", "MONEY", "FAST", "SLOW", "LOW", "BEST", "WHY", "CREDIT", "COMPARE") && !/(^| )(how much|how many|kitn\S*|ktn\S*|कितन\S*|amount)( |$)/.test(said) && (soldWord || buyVerb)
    && (/(^| )(what|which|kya|kaunsa|kaunsi|kaunse|kaun|konsa|konsi|konse|list|kin|क्या|कौन|कौनसा|कौनसी|कौनसे|किन|लिस्ट)( |$)/.test(said)) && !/(^| )(the|my|ki|total|की) (sell|sale|sales|selling)( |$)|what (is|was) (the )?(sell|sale)/.test(said);
  if (has("GOODSIN")) return { kind: "unknown", why: "NOT_SUPPORTED", what: "receipts" };
  if (custom); // settled above
  else if (has("WHY") && (has("ORDER") || (last && ORDERING.includes(last.metric)))) pick("reorderWhy");
  else if (has("WHY")) return { kind: "unknown", why: "NOT_SUPPORTED", what: "why" };
  else if (has("REPORT")) pick("report", { report: /Month/.test(typeof main === "string" ? main : "") || tokens.some((t) => t.tags.includes("MONTH")) ? "month" : "week" });
  else if (unsold && has("WASTE")) ask.unsoldOrWaste = true;
  else if (has("EXPIRY") && has("WASTE") && !has("NOT")) pick("waste");
  else if (has("EXPIRY")) pick("expiry", { ...((still || /\b(expired|already)\b|expire ho (gay|chuk)|एक्सपायर हो (ग|चु)|nikal (gaya|gayi|chuk)|निकल (गई|गया|चुक)|हो (चुका|चुके|गया|गए)/.test(said)) && !next && !count && { part: "past" }), days: next?.next ?? count ?? { today: 1, thisWeek: 7, thisMonth: 30 }[main] ?? 30 });
  else if (has("ROT") && unsold) pick("dead");
  else if (rotting) ask.unsoldOrWaste = true;
  else if (has("WASTE", "ROT")) pick("waste");
  else if (wasOut) pick("stockouts");
  else if (noBuyer) pick("dead");
  else if (has("RUNOUT") && !ids && !has("HOWLONG")) pick("runout");
  else if (has("DELIVERY") && (has("RUNOUT", "OUT", "LOW") || /before|pehle|पहले|আগে/.test(clean(text)))) pick("runout");
  else if ((has("HOWLONG") && (has("STOCK", "LAST_LONG", "RUNOUT", "OUT", "LEFTOVER") || /\blast\b/.test(clean(text)))) || (has("RUNOUT") && ids) || (has("LAST_LONG") && ids)) pick("daysLeft");
  else if (ids && has("ORDER") && has("FUTURE") && /(^| )(people|customers|they|log|grahak)( |$)/.test(clean(text))) pick("forecastItem", { days: next?.next ?? count ?? 7 });
  else if (has("ORDER")) pick("reorder", advice && { aim: "profit" });
  else if (unsold || (has("CHALTA") && has("NOT")) || (sale && has("ATALL") && has("NOT"))) pick("dead");
  else if (has("SLOW") && (sale || !has("STOCK"))) pick("slow", { basis: has("PROFIT") ? "profit" : has("MONEY") ? "money" : "units" });
  else if (has("PROFIT") && has("FAST")) pick("top", { basis: "profit" });
  else if (has("EARN") && has("FAST", "WHICH")) ask.earn = true;
  else if (sale && has("FAST", "BEST")) pick("top", { basis: has("MONEY") ? "money" : "units" });
  else if (!ids && !group && has("MONEY") && has("FAST") && (has("WHICH") || /(^| )kis( |$)/.test(clean(text)))) pick("top", { basis: "money" });
  else if (has("PROFIT")) pick("profit");
  else if (has("EARN")) ask.earn = true;
  else if (has("REFUND") && !has("CREDIT", "REPAY")) pick("refunds", way && { way });
  else if (unpaid) pick("outstanding", customer && { customerId: customer });
  else if (has("CREDIT") && /to be collected|to collect|yet to|still/.test(clean(text))) pick("outstanding");
  else if (has("REPAY") || (has("PAID") && has("CREDIT", "DUE")) || (has("DUE") && has("COLLECT", "REFUND") && !customer && main) || (has("CREDIT") && has("REFUND", "COLLECT"))) pick("repaid", way && { way });
  else if (has("DUE") || customer || (has("CREDIT") && !has("GAVE", "SALE") && !main)) pick("outstanding", customer && { customerId: customer });
  else if (has("CREDIT")) pick("creditGiven");
  else if (has("CASH", "UPI", "COLLECT", "PAID") && !(sale && !has("CASH", "UPI"))) pick("collections", way && { way });
  else if (!ids && !group && has("OUT", "LOW") && !sale) pick("shelf", has("OUT") && has("LOW") ? {} : { part: has("OUT") ? "out" : "low" });
  else if (listed) pick("soldList");
  else if (sale || (future && (ids || group))) {
    if (future && has("SOFAR")) ask.actual = true;
    else if (future && !(has("PAST") && !next && !has("FSALE"))) pick(ids || group ? "forecastItem" : next ? "forecastShop" : main === "today" || !main ? (count ? "forecastShop" : "forecastToday") : "forecastShop", { days: next?.next ?? count ?? (main === "today" ? 1 : main === "thisMonth" ? 30 : 7) });
    else pick(ids || group ? "itemSales" : "sales");
  } else if (has("STOCK", "OUT", "LOW", "LEFTOVER") || ((ids || group) && /kitn|how many|कितन|কত/.test(clean(text)))) {
    if (ids || group) pick("stock"); else if (has("LEFTOVER") && !has("STOCK")) pick("outstanding"); else ask.which = true;
  }

  if (!q.metric && !ask.unsoldOrWaste && !ids && !group && !main && ((has("NOT") && !sale && (has("WHICH") || /(^| )(kya|क्या|what)( |$)/.test(clean(text)))) || /(^| )none( |$)/.test(clean(text)))) pick("shelf", { part: "out" }); // "what do I not have?"
  const settled = last && tokens.length <= 5;
  if (!q.metric && !ask.earn && !ask.actual && !ask.which && !ask.unsoldOrWaste) {
    if ((ids || group) && !settled && /(^| )(have|has|there|available|count|ginti|गिनती|hai|hain|h|है|हैं|আছে)( |$)/.test(clean(text))) pick("stock"); // "is there any milk?"
    else if (!ids && !group && !settled && uniq.length > 1 && cmp) pick("sales"); // "is today better than yesterday?"
    else if (!ids && !group && !settled && has("TOTAL") && main && !unknown.length) pick("sales");
  }
  if (has("DAYBEFORE") && !main && last?.period) { const p = rangeOf(last.period, now, clock); if (p.from === p.to) main = { from: addDays(p.from, -1), to: addDays(p.from, -1) }; }

  // ---- a short follow-up takes over what was already settled
  const small = !q.metric && !ask.actual && !ask.earn && !ask.unsoldOrWaste && last;
  if (small && (main || way || ids || group || next || has("ONLY", "BOTH", "COMPARE") || customer)) {
    if (next) { if (!["forecastItem", "forecastShop", "reorder", "expiry"].includes(last.metric)) { if (last.metric === "sales" || last.metric === "itemSales") pick(last.metric === "sales" ? "forecastShop" : "forecastItem", { days: next.next, products: last.products, group: last.group }); } else Object.assign(q, structuredClone(last), { days: next.next }); }
    else Object.assign(q, structuredClone(last));
    if (q.metric) {
      if (way) { if (["sales", "itemSales", "collections"].includes(q.metric)) { q.metric = "collections"; delete q.products; delete q.group; delete q.basis; } q.way = way; }
      if (has("BOTH")) { delete q.way; if (q.metric === "sales") q.metric = "collections"; }
      if (ids || group) { delete q.group; delete q.products; if (["sales", "collections"].includes(q.metric)) { q.metric = "itemSales"; delete q.way; } if (["shelf", "outstanding"].includes(q.metric)) { q.metric = "stock"; delete q.part; delete q.customerId; } if (["forecastToday", "forecastShop"].includes(q.metric)) { q.metric = "forecastItem"; q.days ??= 7; } }
      if (main && has("COMPARE") && last.period && last.period !== main) { cmp = main; main = null; } // "compare with yesterday" keeps the period asked about
      if (main) delete q.compare;
    }
  } else if (q.metric === "reorderWhy" && !ids && last?.products) ids = last.products;
  else if (["reorder", "daysLeft", "runout", "stock", "expiry"].includes(q.metric) && !ids && !group && last?.products && tokens.length <= 5 && !has("WHICH", "ALL", "OUT", "LOW") && !/(^| )(what|which|kya|क्या)( |$)/.test(clean(text))) ids = last.products; // "how long will it last?"
  if (q.metric && (ids || group)) { if (group && !ids) q.group = group; else q.products = ids; }
  if (/(^| )(without|bina|बिना)( |$)/.test(said) && !["dead", "shelf", "stockouts"].includes(q.metric)) strange.push(/(without|bina|बिना)/.exec(said)[0]);
  // "not sold in a month" means the last 30 days, not since the first of the month.
  if (["dead", "stockouts"].includes(q.metric) && main && past.every((x) => x.weak)) main = main === "thisWeek" ? "last7" : "last30";
  // Bills and purchases already happened, so "kal" can only be yesterday.
  if (ask.kal && !main && ["bills", "bought", "buyers", "soldList"].includes(q.metric)) { const p = tokens.some((t) => t.tags.includes("PARSO")) ? addDays(dayOf(now, clock), -2) : null; main = p ? { from: p, to: p } : "yesterday"; ask.kal = false; }
  if (main && q.metric) q.period = main;
  if (count && q.metric && !next && !main && !["expiry", "forecastItem", "forecastShop", "reorder", "daysLeft"].includes(q.metric)) q.period = "last" + count;
  if (cmp && q.metric) q.compare = cmp;

  const DATED = ["soldList", "bills", "bought", "buyers", "sales", "itemSales", "collections", "refunds", "creditGiven", "repaid", "profit", "top", "slow", "dead", "stockouts", "waste", "report"];
  if (strange.length) return { kind: "ask", ask: "UNKNOWN_WORD", said: strange.join(" "), query: q.metric ? q : null };
  if (ask.kal && (DATED.includes(q.metric) || !q.metric) && !ask.earn) return { kind: "ask", ask: "KAL", query: q.metric ? q : null };
  if (ask.dates && !cmp && (q.metric || last)) return { kind: "ask", ask: "WHICH_DATE", periods: ask.dates, query: q.metric ? q : { ...last } };
  if (ask.unsoldOrWaste) return { kind: "ask", ask: "UNSOLD_OR_WASTE", period: main, products: ids, group };
  if (ask.actual) return { kind: "ask", ask: "ACTUAL_OR_EXPECTED" };
  if (ask.earn) return { kind: "ask", ask: "SALES_OR_PROFIT", period: main, top: has("FAST", "WHICH") };
  if (!q.metric) {
    if (ask.which) return { kind: "ask", ask: "WHICH_PRODUCT" };
    if (ids || group) return ids?.length > 1 ? { kind: "ask", ask: "WHICH_ONE", products: ids, query: { v: 1, metric: "stock" } } : { kind: "ask", ask: "WHAT_ABOUT_IT", products: ids, group };
    if (has("PRICE")) return { kind: "unknown", why: "NOT_SUPPORTED", what: "price" };
    if (has("HELLO")) return { kind: "hello" };
    if (has("THANKS")) return { kind: "thanks" };
    if (has("HELP")) return { kind: "help" };
    return main || has("PAST", "SOFAR") ? { kind: "ask", ask: "WHAT_ABOUT_DATE", period: main } : { kind: "unknown", why: "NOT_UNDERSTOOD" };
  }
  if (has("PRICE") && !["profit", "top"].includes(q.metric) && ids) return { kind: "unknown", why: "NOT_SUPPORTED", what: "price" };
  const single = ["itemSales", "stock", "forecastItem", "reorderWhy", "daysLeft", "reorder"];
  if (q.metric === "sales" && q.products) q.metric = "itemSales";
  if (q.products?.length > 1 && (single.includes(q.metric) || DATED.includes(q.metric)) && !(small && !goods.mentions)) return { kind: "ask", ask: "WHICH_ONE", products: q.products, query: q };
  if (DATED.includes(q.metric) && !q.period && tokens.length <= 4 && last?.period && !has("SOFAR") && q.metric !== "report" && (!["bought", "buyers"].includes(q.metric) || ["bought", "buyers"].includes(last.metric))) q.period = last.period; // "only cash?", "and profit?"
  if (DATED.includes(q.metric) && !q.period && !["bought", "buyers"].includes(q.metric) && !(q.metric === "repaid" && q.customerId)) q.period = q.metric === "report" ? (q.report === "month" ? "thisMonth" : "thisWeek") : ["top", "slow", "dead", "stockouts"].includes(q.metric) ? "last30" : q.metric === "waste" ? "thisMonth" : "today";
  if (q.metric === "report") q.report = /Month/.test(q.period) ? "month" : "week";
  const p = q.period && rangeOf(q.period, now, clock);
  if (p && p.from > dayOf(now, clock)) return { kind: "ask", ask: "BAD_DATE", said: p.from };
  if (q.metric === "dead" && q.period === "last30") delete q.period; // the usual period; the answer names it
  for (const k of Object.keys(q)) if (q[k] == null) delete q[k];
  if (!["forecastItem", "forecastShop", "expiry"].includes(q.metric)) delete q.days;
  if (!DATED.includes(q.metric)) { delete q.period; delete q.compare; }
  if (q.days > 90) return { kind: "ask", ask: "BAD_DATE", said: q.days + " days" };
  const wrong = checkQuery(q);
  return wrong ? { kind: "unknown", why: "NOT_UNDERSTOOD", detail: wrong } : { kind: "query", query: q, tomorrow: !!next?.tomorrow, fixed: tokens.filter((t) => t.fixed).map((t) => [t.w, t.fixed]) };
}
