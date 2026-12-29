/* Which customer does a question name? Piyush's Tara looks at the first word of a name and takes the first customer that fits.
   Here the whole name counts, and when several customers fit, the app asks. For Tara every customer gets a code word; the names come back in her answer. */
import { GROUPS, LEXICON, MONTHS, NUMBERS, WEEKDAYS, clean, loose } from '../../backend/tara/words.js';

const HINDI = { क: 'k', ख: 'k', ग: 'g', घ: 'g', च: 'c', छ: 'c', ज: 'j', झ: 'j', ट: 't', ठ: 't', ड: 'd', ढ: 'd', ण: 'n', त: 't', थ: 't', द: 'd', ध: 'd', न: 'n', प: 'p', फ: 'f', ब: 'b', भ: 'b', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 's', ष: 's', स: 's', ह: 'h', 'ं': 'n', अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ए: 'e', ऐ: 'e', ओ: 'o', औ: 'o', 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o', 'ृ': 'ri' };
const isHindi = w => /[\u0900-\u097f]/.test(w);
/** The sound of a name, alike for both scripts. An "a" inside is not always written in Hindi, so it only counts at the ends: Ram is not Rama, and not Reema. */
export function sound(w) {
  const s = isHindi(w) ? [...w].map(c => HINDI[c] ?? '').join('') : w.replace(/ch+/g, 'C').replace(/c/g, 'k').replace(/C/g, 'c').replace(/ph/g, 'f').replace(/([kgjtdbs])h/g, '$1').replace(/w/g, 'v').replace(/z/g, 'j').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ai/g, 'e').replace(/au/g, 'o');
  return s.replace(/(.)\1+/g, '$1').replace(/(?<=.)a(?=.)/g, '').replace(/(.)\1+/g, '$1');
}
const same = (name, said) => name === said || (name.length > 3 && isHindi(name) === isHindi(said) && loose(name) === loose(said)) || (isHindi(name) !== isHindi(said) && sound(said).length > 1 && sound(name) === sound(said));
const number = w => /^\d/.test(w ?? '') || NUMBERS.has(w), ordinary = w => LEXICON.has(w) || number(w) || MONTHS.has(w) || WEEKDAYS.has(w) || GROUPS.has(w);

/** Every customer named in the words: [{ at, len, ids }]. Several ids: it is not clear which one is meant. */
export function namedCustomers(words, dues, products = []) {
  const people = dues.map(d => ({ id: d.customerId, n: clean(d.name).split(' ').filter(Boolean) })).filter(p => p.n.length), goods = products.flatMap(p => [p.name, p.nameHi, ...(p.aliases ?? [])]).filter(Boolean).map(n => clean(n).split(' ')), found = [];
  // how much of a product's name is written here: "Test soap" is not the customer "Test Customer"
  const product = i => Math.max(0, ...goods.filter(g => { for (let j = Math.max(0, i - g.length + 1); j <= i; j++) if (g.every((w, k) => words[j + k] === w)) return true; return false; }).map(g => g.length));
  for (let i = 0; i < words.length;) {
    let len = 0, fit = [];
    for (const p of people) { let k = 0; while (k < p.n.length && i + k < words.length && (same(p.n[k], words[i + k]) || (words[i + k] === p.n[k] + 's' && !ordinary(words[i + k])))) k++; if (k > len) { len = k; fit = [p]; } else if (k && k === len) fit.push(p); }
    if (!len || (len === 1 && ordinary(words[i])) || product(i) >= len) { i++; continue; }
    // "Customer Two" when only "Customer One" is written down is somebody else
    const other = fit.length === 1 && fit[0].n.length > len && number(fit[0].n[len]) && number(words[i + len]);
    found.push({ at: i, len, ids: fit.map(p => p.id), other }); i += len;
  }
  return found;
}

const LETTERS = 'bcdgklmnrt';
/** Code words for customers, the same ones for as long as this chat lasts. */
export class CodeNames {
  #codes = new Map(); #names = new Map();
  #code(id) { let c = this.#codes.get(id); if (!c) { c = 'xq' + String(this.#codes.size).padStart(5, '0').replace(/\d/g, x => LETTERS[x]) + 'xq'; this.#codes.set(id, c); } return c; }
  hide(view) { return !view.dues ? view : { ...view, dues: view.dues.map(d => { const c = this.#code(d.customerId); this.#names.set(c, d.name); return { ...d, name: c }; }) }; }
  put(words, found) { const out = [...words]; for (const f of [...found].reverse()) out.splice(f.at, f.len, this.#code(f.ids[0])); return out.join(' '); }
  show(x) { return typeof x === 'string' ? x.replace(/xq[bcdgklmnrt]+xq/gi, c => this.#names.get(c.toLowerCase()) ?? c) : Array.isArray(x) ? x.map(y => this.show(y)) : x; }
}
