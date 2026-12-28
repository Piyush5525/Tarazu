/* What the app adds around Piyush's Tara. His files are not changed. Nothing here can write to the shop.
   1. withSizes: the app keeps the size in the name ("Bath Soap 100 g"), Tara looks for it in a field of its own.
   2. reword: three kinds of question she took for something else, said in words she knows.
   3. customer-names.mjs: the whole name of a customer counts, and she asks when several customers fit.
   4. corrected: three answers that were wrong or said too little.
   5. A longer question of its own never takes over the subject of the question before it. */
import { bookOf, figures } from '../../backend/shop/figures.js';
import { speaker } from '../../backend/tara/say.js';
import { Tara, answer } from '../../backend/tara/tara.js';
import { rangeOf } from '../../backend/tara/understand.js';
import { CodeNames, namedCustomers } from './customer-names.mjs';
import { LEXICON, MONTHS, NUMBERS, WEEKDAYS, clean } from '../../backend/tara/words.js';

const SIZE = /(?<![\p{L}\p{N}.])(\d+(?:\.\d+)?)\s*(kgs?|kilo|gms?|grams?|g|ml|ltrs?|lit(?:re|er)s?|l)(?![\p{L}\p{N}])/giu;
const unit = w => /^k/i.test(w) ? 'kg' : /^g/i.test(w) ? 'g' : /^m/i.test(w) ? 'ml' : 'l';
/** One clear size in a name -> its size, and the name without it. Several sizes, or a multipack ("4 x 50 g"), are left alone. */
export function splitSize(name) {
  const all = [...name.matchAll(SIZE)]; if (all.length !== 1 || /\d\s*[x×*]\s*\d|[x×*]\s*\d+\s*$/i.test(name)) return null;
  const [m] = all, size = +m[1], base = (name.slice(0, m.index) + ' ' + name.slice(m.index + m[0].length)).replace(/[(\[]\s*[)\]]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,–-]+|[\s,–-]+$/g, '');
  return size > 0 && /\p{L}/u.test(base) ? { base, packSize: size, packUnit: unit(m[2]) } : null;
}
export const withSizes = adapter => Object.freeze({
  viewer: s => adapter.viewer(s),
  read: async s => { const b = await adapter.read(s); return { ...b, products: b.products.map(p => { const x = p.packSize ? null : splitSize(p.name); return x ? { ...p, packSize: x.packSize, packUnit: x.packUnit, aliases: [...(p.aliases ?? []), x.base] } : p; }) }; }
});

const LOOK = new Set(['TELL', 'WHICH']), PLAIN = new Set(['', 'TELL', 'WHICH', 'BILL', 'PAST', 'TODAY', 'YESTERDAY', 'KAL', 'PARSO', 'DAY', 'WEEK', 'MONTH', 'THIS', 'LAST', 'ALL']);
const tag = w => LEXICON.get(w), dated = w => MONTHS.has(w) || WEEKDAYS.has(w) || NUMBERS.has(w) || /^\d/.test(w);
/** "show me today's bills", "aaj ke bill dikhao": which bills there are, and nothing else in the question. */
function billList(t) {
  const w = t.split(' '), i = w.findIndex(x => tag(x) === 'BILL'); if (i < 0) return null;
  if (!w.some(x => LOOK.has(tag(x)) || /^(what|list|see|look|kya|dekh\S*|क्या|देख\S*|लिस्ट)$/.test(x)) || !w.every(x => PLAIN.has(tag(x)) || dated(x))) return null;
  if (/(^| )(how|kitn\S*|कितन\S*|who\S*|whom|kis\S*|किस\S*|make|making|need|want|chahiye|चाहिए|big|small|large|high\S*|max\S*|average|new|first|second|third|final|half|per|percent|payments?|paid|wrong|right)( |$)/.test(t)) return null;
  if (dated(w[i - 1] ?? '') && !MONTHS.has(w[i - 1]) && !WEEKDAYS.has(w[i - 1]) || ['LAST', 'THIS'].includes(tag(w[i - 1]))) return null; // "last bill", "last 5 bills", "this bill": single bills
  const many = /[\u0900-\u097f]/.test(t) ? 'कितने बिल' : /(^| )(aaj|aj|kal|ke|ki|ka|dikh\S*|bata\S*|dekh\S*|kaun\S*|kya)( |$)/.test(t) ? 'kitne bill' : 'how many bills';
  return w.map((x, k) => k === i ? many : LOOK.has(tag(x)) || /^(me|us|what|list|see|look|mujhe|मुझे|kya|क्या|dekh\S*|देख\S*)$/.test(x) ? '' : x).filter(Boolean).join(' ');
}
/** -> { text, about }: the question in words Tara knows. Anything else stays exactly as it was typed. */
export function reword(said) {
  if (typeof said !== 'string' || said.length > 400) return { text: said };
  const t = clean(said), mine = /(^| )(i|we)( \S+)? (have|need|got|supposed|yet|left)( \S+)? to (pay|give|settle|clear)( |$)|(^| )(suppliers?|wholesalers?|distributors?)( |$)/.test(t);
  if (!mine) {
    const owe = t.replace(/(^| )(?:(?:still|yet) )?(?:(?:have|has|need|needs|got|is|are|am)(?: (?:still|yet|supposed|left|due))*|yet|left|supposed) to (?:pay|settle|clear)(?: (?:me|us))?(?: back)?(?: (?:my |the |their )?(?:money|dues|bills?))?(?= |$)/, '$1owe me');
    if (owe !== t) return { text: owe };
  }
  if (/(^| )(anything|something|nothing|items?|products?|goods|things?|stock|packets?|pieces?|what|which)( |$)/.test(t) && !/(^| )(customers?|people|persons?|who|nobody|anyone|someone)( |$)/.test(t)) {
    const back = t.replace(/(^| )(?:come|comes|came|coming|sent|brought) back(?= |$)/, '$1returned'); if (back !== t) return { text: back, about: 'goodsBack' };
  }
  if (/(^| )(wapas|vapas|waapas|वापस)( |$)/.test(t) && /(^| )(maal|mal|samaan|saman|saamaan|cheez\S*|माल|सामान|चीज\S*)( |$)/.test(t) && !/(^| )(pais[ae]|rupa\S*|udha+r\S*|cash|upi|पैस[ाे]|रुप\S*|उधार\S*|kisne|किसने)( |$)/.test(t)) return { text: said, about: 'goodsBack' };
  const bills = billList(t); return bills ? { text: bills, about: 'bills' } : { text: said };
}
/** Does this lean on the question before? "and yesterday?", "how much was it last week", "why so many?" */
const leans = t => t.split(' ').length < 5 || /(^| )(and|also|aur|or|what about|how about|only|just|sirf|bas|both|dono|compared?|than|versus|vs|it|that|those|them|same|instead|before|pehle|uska|uski|uske|iska|iski|iske|usme|why|kyun?|kyon|और|सिर्फ|केवल|दोनों|वही|उसका|उसकी|इसका|इसकी|पहले|क्यों)( |$)/.test(t);
const SEE = { en: 'To read each bill, open Analytics and tap the day.', hi: 'हर बिल देखने के लिए Analytics खोलकर दिन दबाइए।', hg: 'Har bill dekhne ke liye Analytics kholkar din dabaiye.' };
const NONE = { en: 'No goods came back.', hi: 'कोई सामान वापस नहीं आया।', hg: 'Koi samaan wapas nahi aaya.' };

const WHO = { en: ['Which customer do you mean?', 'Please ask again with the full name of the customer.'], hi: ['कौन सा ग्राहक?', 'ग्राहक का पूरा नाम लिखकर फिर से पूछिए।'], hg: ['Kaun sa grahak?', 'Grahak ka poora naam likhkar phir se poochiye.'] };

const MORE = {
  slow: { en: 'New and sold-out products are counted here too.', hi: 'इसमें नए और खत्म हो चुके सामान भी गिने हैं।', hg: 'Isme naye aur khatam ho chuke samaan bhi gine hain.' },
  noDate: { en: 'has no date on the pack', hi: 'पैकेट पर तारीख नहीं है', hg: 'packet par tareekh nahi hai' },
  nothing: { en: w => `Nothing is written down ${w}.`, hi: w => `${w} कुछ भी दर्ज नहीं है।`, hg: w => `${w} kuch bhi darj nahi hai.` }
};
const DATED_MONEY = ['profit', 'collections', 'refunds', 'creditGiven', 'repaid', 'bills'];
/** Three answers of Tara put right, from the same records. The figures come from Piyush's own functions. */
export function corrected(a, view, outlook) {
  const q = a.query; if (a.kind !== 'answer' || !q || !MORE.slow[a.lang]) return a;
  const s = speaker(a.lang), book = bookOf(view), name = id => book.products.get(id).name, only = q.products ?? (q.group ? view.products.filter(p => p.category === q.group).map(p => p.id) : null), set = only && new Set(only);
  const range = p => rangeOf(p, view.observedAt, book.clock), sales = () => answer(view, outlook, { v: 1, metric: set ? 'itemSales' : 'sales', period: q.period ?? 'today', ...(q.products && { products: q.products }), ...(q.group && { group: q.group }) }, a.lang);
  const when = () => { const [before, after] = s.t('salesNone', { when: '\u0001' }).split('\u0001'), t = answer(view, outlook, { v: 1, metric: 'top', basis: 'units', period: q.period ?? 'today' }, a.lang).text; return t.startsWith(before) && t.endsWith(after) ? t.slice(before.length, t.length - after.length) : null; };
  // sold least: "no sales" was said when only new or sold-out products had been sold
  if (q.metric === 'slow' && !a.figures?.slow) {
    const money = q.basis === 'money', p = q.period ?? 'last30', sold = figures(view, range(p), set).items.filter(x => x.sold > 0), list = sold.filter(x => money || book.products.get(x.productId).unit === 'pc').map(x => ({ id: x.productId, n: money ? x.netPaise : x.sold - x.returned })).sort((x, y) => x.n - y.n || (name(x.id) < name(y.id) ? -1 : 1)).slice(0, 5);
    if (!sold.length) return a; if (!list.length) return sales();
    const [b4, aft] = s.t('salesNone', { when: '\u0001' }).split('\u0001'), w = a.text.slice(b4.length, a.text.length - aft.length), v = x => money ? s.money(x.n) : s.qty(x.n, book.products.get(x.id));
    return { ...a, figures: { ...a.figures, slow: list.map(x => x.id) }, text: s.t('slowIs', { when: w, item: name(list[0].id), v: v(list[0]) }), lines: [...list.slice(1).map((x, i) => `${i + 2}. ${name(x.id)}: ${v(x)}`), ...a.lines, MORE.slow[a.lang]] };
  }
  // the date of one product, also when it is far away
  if (q.metric === 'expiry' && q.products && !q.part && !a.figures.soon.length && !a.figures.past.length) {
    const mine = view.batches.filter(b => set.has(b.productId) && b.qty > 0), rows = mine.filter(b => b.date).sort((x, y) => x.date.value < y.date.value ? -1 : 1).map(b => `${name(b.productId)}: ${s.qty(b.qty, book.products.get(b.productId))}, ${s.t('k_' + b.date.kind)} ${s.date(b.date.value)}`), none = [...new Set(mine.filter(b => !b.date && b.noDateOnPack).map(b => `${name(b.productId)}: ${MORE.noDate[a.lang]}`))], all = [...rows, ...none];
    if (all.length) return { ...a, text: all[0], lines: [...all.slice(1, 8), ...(all.length > 8 ? [s.t('more', { n: all.length - 8 })] : []), ...(rows.length ? [a.text] : []), ...a.lines] };
  }
  // unknown is not 0: nothing sold means no profit to tell, and before the first record nothing is known
  if (DATED_MONEY.includes(q.metric) && !q.customerId) {
    const r = range(q.period ?? 'today'), f = figures(view, r, set);
    if (!book.first || r.to < book.first) { const w = f.bills ? null : when(); if (w) return { ...a, text: MORE.nothing[a.lang](w), lines: [], figures: null, compare: undefined }; }
    if (q.metric === 'profit' && !f.bills && !f.returnCount) { const x = sales(); return { ...a, text: x.text, lines: x.lines, figures: null, compare: undefined }; }
  }
  return a;
}

/** `reader` is what Tara reads: customers under code words. `plain` is the shop as it is, for everything else. */
export class AppTara extends Tara {
  #code = new CodeNames(); #next = null; #turn = 0;
  constructor(o) { super(o); this.plain = o.reader; this.reader = { open: async shopId => { const ready = this.#next; this.#next = null; return this.#hidden(await (ready ?? this.plain.open(shopId))); } }; }
  #hidden(r) { return r.ok ? { ...r, view: this.#code.hide(r.view) } : r; }
  #named(a) { return a.kind === 'stale' ? a : { ...a, text: this.#code.show(a.text), lines: this.#code.show(a.lines), notes: this.#code.show(a.notes), options: a.options?.map(o => ({ ...o, label: this.#code.show(o.label), ...(o.said && { said: this.#code.show(o.said) }) })) }; }
  reset(o) { this.#turn++; super.reset(o); }
  cancel() { this.#turn++; super.cancel(); }
  async choose(option) { this.#turn++; return this.#named(await this.#right(await super.choose(option))); }
  async #right(a) {
    if (a.kind !== 'answer') return a; const turn = this.#turn, r = await this.plain.open(this.shopId);
    return turn !== this.#turn ? { kind: 'stale' } : r.ok ? corrected(a, r.view, this.outlook(r.view)) : a;
  }
  async ask(said) {
    const turn = ++this.#turn, opened = await this.plain.open(this.shopId); if (turn !== this.#turn) return { kind: 'stale' };
    let q = said, unclear = [], view = opened.ok ? opened.view : null;
    if (view?.dues && typeof said === 'string' && said.length <= 400) { const words = clean(said).split(' '), found = namedCustomers(words, view.dues, view.products); if (found.length) { this.#code.hide(view); q = this.#code.put(words, found); unclear = found.filter(f => f.ids.length > 1 || f.other); } }
    if (typeof said === 'string' && !leans(clean(said))) super.reset();
    this.#next = opened; const a = this.#named(await this.#ask(q)); if (!unclear.length || a.kind === 'stale') return a;
    // nothing about one of them is said before a person chose
    const first = unclear[0].ids[0], uses = x => x?.customerId === first || !!x?.customers?.includes(first), swap = (x, id) => ({ ...x, ...(x.customerId && { customerId: id }), ...(x.customers && { customers: x.customers.map(c => c === first ? id : c) }) });
    if (!uses(a.query) && !a.options?.some(o => uses(o.query))) return a;
    super.reset(); const t = WHO[a.lang] ?? WHO.en, ids = unclear[0].ids, easy = a.kind === 'answer' && unclear.length === 1 && ids.length <= 6, s = speaker(a.lang), name = id => view.dues.find(d => d.customerId === id), twice = id => ids.filter(x => name(x).name === name(id).name).length > 1;
    return { lang: a.lang, lines: [], notes: [], kind: 'ask', ask: 'WHICH_CUSTOMER', text: easy ? t[0] : t[1], options: easy ? ids.map(id => ({ label: name(id).name + (twice(id) ? ` (${s.money(Math.max(0, name(id).paise))})` : ''), lang: a.lang, query: swap(a.query, id) })) : [] };
  }
  async #ask(said) {
    const { text, about } = reword(said), a = await this.#right(await super.ask(text)); if (a.kind !== 'answer' || !about) return a;
    if (about === 'bills' && a.query.metric === 'bills' && SEE[a.lang]) return { ...a, lines: [SEE[a.lang]] };
    if (about === 'goodsBack' && a.query.metric === 'refunds') {
      const r = await this.plain.open(this.shopId); if (!r.ok) return a; const s = speaker(a.lang), book = bookOf(r.view), f = figures(r.view, rangeOf(a.query.period ?? 'today', r.view.observedAt, book.clock), null);
      const list = f.items.filter(x => x.returned > 0).map(x => { const p = book.products.get(x.productId); return `${p.name}: ${s.t('soldBack', { q: s.qty(x.returned, p) })}`; }); return { ...a, lines: [...(list.length ? list : [NONE[a.lang] ?? NONE.en]), ...a.lines] };
    }
    return a;
  }
}
