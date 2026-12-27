// Scores Tara on the frozen final questions, typed text only.
//   node tools/score-tara.mjs [questions.mjs] [result.json]
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ShopReader } from "../backend/shop/contract.js";
import { PracticeAdapter } from "../backend/shop/practice.js";
import { Outlook } from "../backend/forecast/outlook.js";
import { Tara, answer } from "../backend/tara/tara.js";
import { languageOf } from "../backend/tara/understand.js";

const file = process.argv[2] ?? "test/t1-questions/final.mjs", hash = createHash("sha256").update(readFileSync(file, "utf8").replaceAll("\r\n", "\n")).digest("hex");
const { FINAL, TALKS, HELPER } = await import("../" + file);
const path = process.env.TARAZU_MODEL ?? "E:/Tarazu-private/t1-a1/training/model-final.json", model = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
const NOW = Date.parse("2026-12-25T19:30:00+05:30"), reader = (role) => new ShopReader(new PracticeAdapter({ now: () => NOW, role })), owner = reader("owner");
const { view } = await owner.open("practice"), outlook = new Outlook(view, model), before = createHash("sha256").update(JSON.stringify(view.facts)).digest("hex");
const flat = (o) => JSON.stringify(o === null || typeof o !== "object" ? o ?? null : Array.isArray(o) ? o.map(flat) : Object.entries(o).filter(([k, v]) => v != null && k !== "v").sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, flat(v)]));
const FUTURE = ["forecastToday", "forecastShop", "forecastItem", "reorder", "reorderWhy", "daysLeft", "runout"], isAnswer = (w) => typeof w === "object", rows = [], ms = [];
for (const [style, q, want] of [...FINAL, ...TALKS]) {
  const t = new Tara({ reader: owner, shopId: "practice", model }), list = [q].flat(); let a, all = [];
  for (const x of list) { const s = performance.now(); a = await t.ask(x); ms.push(performance.now() - s); all.push(a); }
  const got = a.kind === "answer" ? a.query : a.kind === "ask" ? "ask:" + a.ask : a.kind === "refuse" ? "refuse" : a.kind;
  const r = { style, talk: Array.isArray(q), q: list.join("  →  "), want, got: a.kind === "refuse" ? "refuse: " + a.text : got, text: a.text, lang: a.lang };
  if (isAnswer(want)) {
    const e = answer(view, outlook, { v: 1, ...want }, "en"), hit = a.kind === "answer";
    r.intent = hit && a.query.metric === want.metric; r.goods = hit && flat(a.query.products) === flat(want.products) && a.query.group == want.group && a.query.customerId == want.customerId;
    r.date = hit && flat(a.query.period) === flat(want.period) && flat(a.query.compare) === flat(want.compare) && (a.query.days ?? null) === (want.days ?? null);
    r.number = hit && flat(a.figures) === flat(e.figures) && flat(a.compare?.paise) === flat(e.compare?.paise);
    r.ok = r.intent && r.goods && r.date && r.number;
    r.how = r.ok ? "right" : hit ? "wrong answer" : a.kind === "ask" ? "needless question" : a.kind === "refuse" ? "wrongly refused" : "not answered";
    r.mixed = hit && FUTURE.includes(a.query.metric) !== FUTURE.includes(want.metric);
  } else {
    const [k, v] = want.split(":"), screen = { stock: /stock screen|स्टॉक स्क्रीन/, bill: /counter screen|काउंटर/, money: /customer screen|ग्राहक स्क्रीन/, order: /order nahi karti|never place orders|ऑर्डर नहीं/, price: /item screen|सामान स्क्रीन/ };
    r.ok = k === "refuse" ? a.kind === "refuse" && screen[v].test(a.text) : k === "ask" ? got === want : a.kind === "unknown";
    r.how = r.ok ? "right" : a.kind === "answer" ? "answered instead of asking or refusing" : a.kind === "refuse" ? "refused, wrong screen" : "other reply"; r.mixed = false;
  }
  rows.push(r);
}
let leaks = 0;
for (const q of HELPER) { const a = await new Tara({ reader: reader("helper"), shopId: "practice", model }).ask(q); if (a.kind === "answer" || a.figures || /₹/.test(JSON.stringify(a))) leaks++; }
const n = (f, l = rows) => l.filter(f).length, part = (l) => ({ questions: l.length, right: n((r) => r.ok, l) }), ans = rows.filter((r) => isAnswer(r.want)), other = rows.filter((r) => !isAnswer(r.want));
ms.sort((a, b) => a - b);
const out = { questionsHash: hash, at: new Date().toISOString(), estimates: !!model, all: part(rows), byStyle: Object.fromEntries(["en", "hi", "hg"].map((s) => [s, part(rows.filter((r) => r.style === s))])), talks: part(rows.filter((r) => r.talk)),
  answerable: { questions: ans.length, intent: n((r) => r.intent, ans), goods: n((r) => r.goods, ans), date: n((r) => r.date, ans), number: n((r) => r.number, ans), ...Object.fromEntries(["wrong answer", "needless question", "not answered", "wrongly refused"].map((k) => [k, n((r) => r.how === k, ans)])) },
  shouldAskOrRefuse: { ...part(other), "answered instead": n((r) => r.how.startsWith("answered"), other) }, actualAndForecastMixedUp: n((r) => r.mixed), replyLanguageDiffers: n((r) => r.lang !== r.style && !(r.style === "hg" && /[ऀ-ॿ]/.test(r.q))),
  helper: { questions: HELPER.length, leaks }, recordsChanged: createHash("sha256").update(JSON.stringify((await owner.open("practice")).view.facts)).digest("hex") !== before, msPerQuestion: { middle: +ms[ms.length >> 1].toFixed(1), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(1), slowest: +ms.at(-1).toFixed(1) } };
console.log(JSON.stringify(out, null, 1));
for (const r of rows.filter((r) => !r.ok)) console.log(`${r.how.toUpperCase()} [${r.style}] ${r.q}\n   wanted ${JSON.stringify(r.want)}\n   got    ${JSON.stringify(r.got)}  ${r.text.split("\n")[0].slice(0, 90)}`);
for (const r of rows.filter((r) => r.lang !== r.style)) console.log("LANGUAGE", r.style, "->", r.lang, r.q);
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify({ ...out, rows }, null, 1));
