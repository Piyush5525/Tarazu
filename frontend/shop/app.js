import { speaker } from "../../backend/tara/say.js";
import { Speaker, Voice, browserEngine, spoken } from "../../backend/tara/voice.js";
import { CHECKED_NOW, EXPECTED, checkedSnapshot } from "../../backend/shop/checked-shop.js";
import { cell } from "./csv.js";
import { EXAMPLES, word } from "./labels.js";

const $ = (id) => document.getElementById(id), start = document.body.dataset.start;
/** Text only: nothing typed, heard or stored in a shop is ever read as HTML. */
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat().filter((k) => k != null && k !== false)); return e; };
const clockText = new URLSearchParams(location.search).get("at"), clock = clockText ? Date.parse(clockText + "+05:30") : undefined;

// ---- the worker that does the counting
const brain = new Worker("./brain.js"), waiting = new Map();
let calls = 0;
const fatal = () => { for (const { no } of waiting.values()) no(Error("worker")); waiting.clear(); $("foot").textContent = w("error"); };
brain.onerror = fatal;
brain.onmessage = ({ data }) => { const c = waiting.get(data.id); waiting.delete(data.id); if (!c) return; if (data.error) c.no(Error(data.error)); else { window.lastMs = data.ms; c.ok(data.result); } };
const call = (what, value) => new Promise((ok, no) => { waiting.set(++calls, { ok, no }); brain.postMessage({ id: calls, what, value }); });

const state = { shopId: "practice", role: "owner", lang: "auto", tab: start, kind: "week", which: "this", epoch: 0, page: 0, model: null };
let answerLang = "en";
const lang = () => (state.lang === "auto" ? answerLang : state.lang), w = (k, v) => word(lang(), k, v), say = () => speaker(lang());

// ---- voice
const speakerOut = new Speaker(), voice = new Voice({ engine: window.testEngine ?? browserEngine(), onChange: showVoice });
let talking = null;
function quiet() { speakerOut.stop(); if (talking) { talking.textContent = w("listen"); talking = null; } }
function showVoice(v) {
  const box = $("voice"), busy = ["starting", "listening", "working"].includes(v.state);
  $("mic").disabled = busy;
  box.replaceChildren(); box.hidden = v.state === "idle";
  if (busy) {
    box.append(el("p", {}, w("v_" + v.state)), el("div", { className: "row" }, v.state === "listening" && el("button", { type: "button", className: "main", onclick: () => v.stop() }, w("done")), el("button", { type: "button", onclick: () => v.cancel() }, w("cancel"))));
  } else if (v.state === "review") {
    heard = true;
    $("text").value = v.text; $("text").focus();
    box.append(el("p", {}, w("v_review")), v.unsure && el("p", { className: "small" }, w("v_unsure")), el("div", { className: "row" }, el("button", { type: "button", onclick: () => talk(v.lang) }, w("again")), el("button", { type: "button", onclick: () => { $("text").value = ""; v.cancel(); } }, w("cancel"))));
  } else if (v.state === "failed") {
    box.append(el("p", {}, w("f_" + v.why)), ["missing", "needsDownload"].includes(v.why) ? el("button", { type: "button", onclick: () => { $("ready").open = true; $("ready").scrollIntoView({ block: "nearest" }); } }, w("voiceHere")) : el("button", { type: "button", onclick: () => talk(v.lang) }, w("again")));
  }
}
let heard = false; // the words in the box came from the microphone
const talk = (l) => { quiet(); voice.start(l); };
$("mic").onclick = () => {
  if (state.lang !== "auto") return talk(state.lang);
  quiet();
  $("voice").hidden = false;
  $("voice").replaceChildren(el("p", {}, w("speakIn")), el("div", { className: "row" }, [["hi", "हिन्दी / Hinglish"], ["en", "English"], ["bn", "বাংলা"]].map(([l, name]) => el("button", { type: "button", onclick: () => talk(l) }, name))));
};
speechSynthesis?.getVoices(); // the list is filled in later on some phones

// ---- chat
function answerCard(a) {
  const s = speaker(a.lang), t = (k, v) => word(a.lang, k, v), full = [a.text, ...a.lines.slice(0, 3)].join(" "), card = el("div", { className: "tara", lang: a.lang === "hg" ? "hi-Latn" : a.lang });
  card.dataset.kind = a.kind; if (a.query) card.dataset.query = JSON.stringify(a.query); if (a.figures) card.dataset.figures = JSON.stringify(a.figures);
  card.append(el("p", {}, a.text));
  for (const [x, y] of a.corrected ?? []) card.append(el("p", { className: "small" }, t("read", { a: x, b: y })));
  const list = (x) => el("ul", {}, x.map((l) => el("li", {}, l)));
  if (a.lines.length > 4) card.append(list(a.lines.slice(0, 3)), el("details", {}, el("summary", {}, t("numbers")), list(a.lines.slice(3)))); else if (a.lines.length) card.append(list(a.lines));
  if (a.notes.length) card.append(el("p", { className: "small" }, a.notes.join(" ")));
  if (a.options?.length) card.append(el("div", { className: "options" }, a.options.map((o) => el("button", { type: "button", onclick: (e) => { for (const b of e.target.parentNode.children) b.disabled = true; send(o.label, () => call("choose", { option: o })); } }, o.label))));
  const listen = el("button", { type: "button", onclick: () => {
    if (talking === listen) return quiet();
    quiet();
    if (speakerOut.say(spoken(full, a.lang), a.lang, quiet)) { talking = listen; listen.textContent = t("stopTalk"); } else { listen.disabled = true; card.append(el("p", { className: "small" }, t("noVoice"))); }
  } }, t("listen"));
  card.append(el("div", { className: "row" }, listen, a.report && el("button", { type: "button", onclick: () => { state.kind = a.report.kind; state.which = a.report.which; tab("report"); } }, t(a.report.kind === "week" ? "openWeek" : "openMonth"))));
  return card;
}
async function send(shown, run) {
  const spokenWords = heard; heard = false;
  quiet(); if (voice.state !== "idle") voice.cancel();
  const epoch = state.epoch, wait = el("div", { className: "tara wait" }, el("p", {}, w("thinking")));
  $("chat").querySelector(".examples")?.remove();
  $("chat").append(el("div", { className: "me" }, shown), wait);
  wait.scrollIntoView({ block: "nearest" });
  const a = await run().catch(() => null);
  if (epoch !== state.epoch) return; // shop, person or chat changed: this answer belongs to nobody
  if (!a) return void (wait.firstChild.textContent = w("error"));
  if (a.kind === "stale") return void wait.remove();
  if (state.lang === "auto" && answerLang !== a.lang) { answerLang = a.lang; labels(); }
  const card = answerCard(a); if (myTest.on) card.append(markRow(remember(shown, a, spokenWords))); wait.replaceWith(card); card.scrollIntoView({ block: "nearest" });
}
$("form").onsubmit = (e) => { e.preventDefault(); const text = $("text").value.trim(); if (!text) return $("text").focus(); $("text").value = ""; send(text, () => call("ask", { text, lang: state.lang })); };
$("text").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("form").requestSubmit(); } };
function freshChat() {
  state.epoch++; quiet(); voice.cancel(); $("text").value = ""; heard = false; previous = "";
  if (myTest.on) return void $("chat").replaceChildren(); // no ready-made questions in the owner's own test
  $("chat").replaceChildren(el("div", { className: "examples" }, el("p", { className: "small" }, w("tryThese")), el("div", { className: "options" }, EXAMPLES[state.lang === "auto" ? "hg" : state.lang].concat(state.lang === "auto" ? [EXAMPLES.en[0], EXAMPLES.hi[0]] : []).map((q) => el("button", { type: "button", onclick: () => send(q, () => call("ask", { text: q, lang: state.lang })) }, q)))));
}
$("clear").onclick = () => { call("forget"); freshChat(); };

// ---- the owner's own test: own questions, own marks, kept only in this browser
const KEEP = "tara-my-test", VERDICTS = ["correct", "wrong", "needless", "refused"];
let previous = "";
const myTest = { on: false, rows: [], ...(() => { try { return JSON.parse(localStorage.getItem(KEEP)) ?? {}; } catch { return {}; } })() };
function keepTest() { try { if (myTest.on || myTest.rows.length) localStorage.setItem(KEEP, JSON.stringify(myTest)); else localStorage.removeItem(KEEP); return true; } catch { return false; } }
function remember(question, a, spokenWords) {
  const row = { time: new Date().toISOString(), shop: state.shopId, person: state.role, language: a.lang, by: spokenWords ? "speech, then checked" : "typing", after: previous, question, reply: a.kind, answer: [a.text, ...a.lines].join(" / "), understood: a.query ? JSON.stringify(a.query) : "", mark: "" };
  previous = question; myTest.rows.push(row); const ok = keepTest(); drawTest(); if (!ok) $("mytest").append(el("p", { className: "small" }, w("t_full")));
  return row;
}
function markRow(row) {
  const box = el("div", { className: "options marks" }, VERDICTS.map((v) => el("button", { type: "button", ariaPressed: "false", onclick: (e) => { row.mark = v; for (const b of e.target.parentNode.children) b.ariaPressed = String(b === e.target); keepTest(); drawTest(); } }, w("t_" + v))));
  return el("div", {}, el("p", { className: "small" }, w("t_how")), box);
}
function testCsv() {
  const head = ["time", "shop", "person", "language", "by", "after", "question", "reply", "answer", "understood", "mark"];
  return "\ufeff" + [head, ...myTest.rows.map((r) => head.map((k) => (k === "mark" ? r.mark || "not marked" : r[k])))].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
function saveFile(text, name) { const a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
/** The hand-made answers, as written in checked-shop.js. Nothing here is asked of Tara. */
function answerSheet() {
  const s = say(), goods = Object.fromEntries(checkedSnapshot().products.map((p) => [p.id, p])), n = (id) => goods[id].name, spans = ["today", "yesterday", "thisWeek", "lastWeek", "thisMonth", "lastMonth"], E = EXPECTED;
  const lines = [["netSales", "net"], ["sold", "gross"], ["returns", "returns"], ["cash", "cashIn"], ["givenBack", "cashBack"], ["upi", "upiIn"], ["credit", "credit"], ["repaid", "repaid"], ["profit", "profit"], ["noCost", "profitUnknown"]];
  return el("details", { id: "sheet" }, el("summary", {}, w("t_sheet")), el("p", { className: "small" }, w("t_sheetNote")), spans.map((k) => el("details", {}, el("summary", {}, `${w("y_" + k)}: ${s.money(E[k].net)}`), table(null, lines.map(([l, f]) => [w(l), s.money(E[k][f])])))),
    table(null, [[w("owed"), s.money(E.dues.total)], [w("out"), E.finished.map(n).join(", ")], [w("low"), E.low.map(n).join(", ")], [w("past"), E.past.map((b) => n(b.slice(2))).join(", ")], [w("y_unsold"), E.unsold.map(n).join(", ")], [w("y_notCounted"), Object.values(E.notCounted).flat().map(n).join(", ")], [w("y_waste"), `${E.waste.products.map(n).join(", ")}: ${s.money(E.waste.cost)}`]]),
    el("details", {}, el("summary", {}, w("y_usable")), table(null, Object.entries(E.usable).map(([id, q]) => [n(id), s.qty(q, goods[id])]))));
}
function drawTest() {
  const box = $("mytest"), open = $("sheet")?.open;
  if (start !== "tara") return void box.replaceChildren();
  if (!myTest.on) return void box.replaceChildren(el("button", { type: "button", id: "t-start", className: "plain", onclick: () => { myTest.on = true; keepTest(); state.shopId = "checked"; state.role = "owner"; $("role").value = "owner"; change(); } }, w("t_start") + (myTest.rows.length ? ` (${myTest.rows.length})` : "")));
  const of = (v) => myTest.rows.filter((r) => r.mark === v).length;
  let sure = false;
  box.replaceChildren(el("div", { className: "card" }, el("p", {}, w("t_about")), el("p", { className: "small" }, w("t_private")),
    el("p", { id: "t-count" }, [w("t_count", { n: myTest.rows.length }), ...VERDICTS.map((v) => `${w("t_" + v)}: ${of(v)}`), `${w("t_unmarked")}: ${of("")}`].join(" · ")), answerSheet(),
    el("div", { className: "options" }, el("button", { type: "button", disabled: !myTest.rows.length, onclick: () => saveFile(testCsv(), `tara-my-test-${new Date().toISOString().slice(0, 10)}.csv`) }, w("t_save")),
      el("button", { type: "button", disabled: !myTest.rows.length, onclick: (e) => { if (!sure) { sure = true; e.target.textContent = w("t_sure"); return; } myTest.rows = []; keepTest(); freshChat(); drawTest(); } }, w("t_delete")),
      el("button", { type: "button", onclick: () => { myTest.on = false; keepTest(); change(); } }, w("t_stop")))));
  if (open) $("sheet").open = true;
}

// ---- what this phone can do with speech. Looking downloads nothing and opens no microphone.
let look = 0;
async function drawReady() {
  const mine = ++look, engine = voice.engine, box = $("readylist");
  if (!$("ready").open) return;
  box.replaceChildren(el("p", {}, w("checking")));
  const rows = await Promise.all([["en", "English"], ["hi", "हिन्दी / Hinglish"], ["bn", "বাংলা"]].map(async ([l, name]) => [l, name, engine.state ? await engine.state(l) : "unknown", speakerOut.state(l)]));
  if (mine !== look) return;
  box.replaceChildren(...rows.map(([l, name, r, s]) => {
    const ask = el("div"), can = r === "needsDownload" && engine.canInstall, card = el("div", { className: "card" }, el("h2", {}, name), table(null, [[w("h_listen"), w("r_" + r)], [w("h_talk"), w("s_" + s)]]), el("p", {}, `${w("h_next")}: ${w("d_" + (r === "needsDownload" && !can ? "noInstall" : ["noLanguage", "noBrowser"].includes(r) ? "type" : r))}`), s !== "stored" && el("p", { className: "small" }, w("d_voice")), ask);
    card.dataset.lang = l; card.dataset.listen = r; card.dataset.talk = s;
    const button = (text, onclick) => el("button", { type: "button", onclick }, w(text));
    const offer = () => ask.replaceChildren(button("i_open", explain));
    const explain = () => ask.replaceChildren(el("p", {}, w("i_about")), el("div", { className: "options" }, button("i_yes", install), button("i_no", offer)));
    const install = () => {
      const done = engine.install(l); // straight from the tap, as the browser demands
      ask.replaceChildren(el("p", {}, w("i_busy")));
      done.then((ok) => { if (mine !== look) return; if (ok) drawReady(); else ask.replaceChildren(el("p", {}, w("i_failed")), button("recheck", drawReady)); });
    };
    if (can) offer(); else if (["unknown", "downloading"].includes(r)) ask.append(button("recheck", drawReady));
    return card;
  }));
}
$("ready").ontoggle = drawReady;
globalThis.speechSynthesis?.addEventListener?.("voiceschanged", drawReady);

// ---- reports
const table = (head, rows) => el("table", {}, head && el("thead", {}, el("tr", {}, head.map((h) => el("th", {}, h)))), el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c) => el("td", {}, c))))));
const card = (title, ...kids) => el("div", { className: "card" }, el("h2", {}, title), kids);
function drawReport(r) {
  const s = say(), money = (p) => (p == null ? w("notKnown") : s.money(p)), name = (id) => r.products[id].name, qty = (q, id) => s.qty(q, r.products[id]), n = r.now, b = r.before, box = $("report"), span = (x) => (x.from === x.to ? s.day(x.from) : `${s.day(x.from)} – ${s.day(x.to)}`);
  box.dataset.net = n.netPaise; box.dataset.kind = r.kind; box.dataset.which = r.which;
  if (n.cash) box.dataset.money = JSON.stringify([n.cash.netPaise, n.upi.netPaise]);
  box.dataset.profit = n.profit?.grossProfitPaise ?? ""; box.dataset.dues = r.dues?.totalPaise ?? "";
  const list = (rows, empty = w("none")) => (rows.length ? table(null, rows) : el("p", { className: "small" }, empty)), out = [];
  const pct = b.netPaise > 0 && n.netPaise >= 0 ? Math.round(((n.netPaise - b.netPaise) * 100) / b.netPaise) : null;
  out.push(el("div", { className: "card" }, el("h2", {}, `${r.shop.name}`), el("p", {}, span(r.range) + (r.range.until ? " " + w("untilNow") : "")), el("p", { className: "big" }, s.money(n.netPaise)), el("p", {}, w("netSales")), el("p", { className: "small" }, w("comparedWith", { a: span(r.range.compare) + (r.range.compare.until ? " " + w("sameTime") : "") }) + `: ${s.money(b.netPaise)}` + (pct === null ? "" : ` (${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%)`))));
  const text = { LATE_DEVICES: (x) => x.names.join(", "), OFFLINE: (x) => (x.lastSyncAt ? s.day(new Date(x.lastSyncAt + 330 * 60000).toISOString().slice(0, 10)) + " " + s.time(x.lastSyncAt, r.shop.zone) : "–"), MISSING_DAYS: (x) => x.days.map(s.day).join(", "), RECORDS_START: (x) => (x.day ? s.day(x.day) : "–"), COST_UNKNOWN: (x) => x.products.map(name).join(", "), CLASH: (x) => x.count, FUTURE: (x) => x.count, NO_DATE: (x) => x.products.map(name).join(", ") }, warn = r.warnings.filter((x) => text[x.code]);
  if (warn.length) out.push(el("div", { className: "card warn" }, el("ul", {}, warn.map((x) => el("li", {}, w("w_" + x.code, { x: text[x.code](x) }))))));
  if (r.trend) {
    const top = Math.max(1, ...r.trend.map((d) => d.netPaise)), tell = el("p", { className: "small", ariaLive: "polite" }, " "), show = (d) => () => (tell.textContent = `${s.day(d.day)}: ${d.missing ? w("noRecords") : s.money(d.netPaise)}`);
    out.push(card(w("byDay"), el("div", { className: "bars" }, r.trend.map((d) => el("button", { type: "button", ariaLabel: `${s.day(d.day)} ${d.missing ? w("noRecords") : s.money(d.netPaise)}`, onmouseenter: show(d), onfocus: show(d), onclick: show(d) }, el("i", d.missing ? { className: "gone" } : { style: `height:${Math.max(0, (d.netPaise / top) * 100)}%` })))), el("div", { className: "ends small" }, el("span", {}, s.day(r.trend[0].day)), el("span", {}, s.day(r.trend.at(-1).day))), tell, el("details", {}, el("summary", {}, w("table")), table(null, r.trend.map((d) => [s.day(d.day), d.missing ? w("noRecords") : s.money(d.netPaise)])))));
  }
  const both = (k, get, f = money) => [w(k), f(get(n)), f(get(b))];
  out.push(card(w("netSales"), table(["", w("now"), w("before")], [both("bills", (f) => f.bills, s.n), both("sold", (f) => f.grossPaise), both("discount", (f) => f.discountPaise), both("returns", (f) => f.returnsPaise), both("netSales", (f) => f.netPaise)])));
  if (n.cash) out.push(card(w("money"), table(["", w("received"), w("givenBack"), w("leftOver")], ["cash", "upi", ...(n.unknownWay.receivedPaise || n.unknownWay.refundedPaise ? ["unknownWay"] : [])].map((k) => [w(k), money(n[k].receivedPaise), money(n[k].refundedPaise), money(n[k].netPaise)])), r.dues && table(null, [[w("credit"), money(n.creditSalesPaise)], [w("repaid"), money(n.repaidPaise)], [w("owed"), money(r.dues.totalPaise)]])));
  out.push(n.profit ? card(w(n.profit.complete ? "profit" : "profitKnown"), table(["", w("now"), w("before")], [both("profit", (f) => f.profit.grossProfitPaise), ...(n.profit.unknownNetPaise || b.profit.unknownNetPaise ? [both("noCost", (f) => f.profit.unknownNetPaise)] : [])])) : card(w("profit"), el("p", { className: "small" }, w("hidden"))));
  const m = r.movers;
  out.push(card(w("bestUnits"), list(m.byUnits.map((x) => [name(x.productId), qty(x.units, x.productId)]))), card(w("bestMoney"), list(m.byMoney.map((x) => [name(x.productId), s.money(x.netPaise)]))));
  if (m.byProfit) out.push(card(w("bestProfit"), list(m.byProfit.map((x) => [name(x.productId), s.money(x.profitPaise)]))));
  if (r.shelf) {
    out.push(card(w("slowest"), list(m.slowUnits.map((x) => [name(x.productId), qty(x.units, x.productId)])), m.noSale.length > 0 && el("p", { className: "small" }, `${w("noSale")}: ${m.noSale.map(name).join(", ")}`)));
    out.push(card(w("out"), list(r.shelf.out.map((x) => [name(x.productId)]))), card(w("low"), list(r.shelf.low.map((x) => [name(x.productId), qty(x.usable, x.productId)]))));
    const e = r.expiry, day = (x) => `${s.t("k_" + x.kind)} ${s.date(x.shown)}`, seen = new Set(), rows = (l) => l.filter((x) => !seen.has(x.batchId) && seen.add(x.batchId)).map((x) => [name(x.productId), qty(x.qty, x.productId), day(x)]);
    out.push(card(w("expiry"), [7, 15, 30].map((d) => [el("p", { className: "small" }, `${w("within", { n: d })}: ${e[d].length}`), e[d].length > 0 && table(null, rows(e[d]))]), el("p", { className: "small" }, w("past") + ": " + e.past.length), e.past.length > 0 && table(null, rows(e.past)), e.undated.length > 0 && el("p", { className: "small" }, w("undated") + ": " + [...new Set(e.undated.map((x) => name(x.productId)))].join(", ")), r.expiryCost && el("p", {}, `${w("valueKnown")}: ${s.money(r.expiryCost.knownPaise)}${r.expiryCost.withoutCost ? " " + w("plusUnknown", { n: r.expiryCost.withoutCost }) : ""}`)));
    if (r.kind === "month") {
      const all = new Map(); for (const x of r.waste.rows) all.set(x.productId, (all.get(x.productId) ?? 0) + x.qty);
      out.push(card(w("dead"), list(r.dead.map((x) => [name(x.productId), qty(x.qty, x.productId), w("days", { d: x.days })]))), card(w("waste"), list([...all].map(([id, q]) => [name(id), qty(q, id)])), r.waste.knownCostPaise !== null && r.waste.entries > 0 && el("p", {}, `${w("knownCost")}: ${s.money(r.waste.knownCostPaise)}${r.waste.withoutCost ? ` (+${r.waste.withoutCost}: ${w("notKnown")})` : ""}`)),
        card(w("excess"), list(r.excess.map((x) => [name(x.productId), qty(x.extra, x.productId), w("days", { d: x.days })]))), card(w("stockouts"), list(r.stockouts.map((x) => [name(x.productId), w("days", { d: x.days })]))));
      const cell = (x) => (x.ok ? qty(Math.round(x.units), x.productId) : w("notKnown"));
      out.push(state.model ? card(w("demand"), el("details", {}, el("summary", {}, w("table")), table(["", ...[7, 15, 30].map((d) => w("days", { d }))], r.demand.map((x) => [name(x.productId), cell(x[7]), cell(x[15]), cell(x[30])]))), el("p", { className: "small" }, w("model"))) : card(w("demand"), el("p", { className: "small" }, w("noModel"))));
    }
    out.push(card(w("orders"), orderList(r, 5)));
  }
  box.replaceChildren(...out);
}
function orderList(r, most) {
  const s = say(), P = r.products, q = (n, o) => s.qty(n, P[o.productId]), o = r.orders;
  if (!state.model) return el("p", { className: "small" }, w("noModel"));
  const row = (x) => el("details", {}, el("summary", {}, `${P[x.productId].name}: ${q(x.order, x)}`), table(null, [[w("expected", { d: x.cover }), q(x.expected, x)], ["+ " + w("reserve"), q(x.reserve, x)], ["− " + w("usable"), q(x.usable, x)], ["− " + w("incoming"), q(x.incoming, x)], ["= " + w("needed"), q(x.need, x)], [w("suggested"), q(x.order, x)]]), el("ul", { className: "small" }, x.flags.map((f) => el("li", {}, s.t(f, { c: q(x.caseSize, x), w: q(x.wasted, x) })))));
  return el("div", {}, el("p", { className: "small" }, w("ordersNote")), o.list.length ? o.list.slice(0, most).map(row) : el("p", {}, w("none")), o.list.length > most && el("button", { type: "button", onclick: () => tab("order") }, `${w("tabOrder")} (${o.list.length})`), o.unknown.length > 0 && el("p", { className: "small" }, w("noSuggest") + ": " + o.unknown.map((x) => P[x.productId].name).join(", ")), el("p", { className: "small" }, w("model")));
}
async function load() {
  const page = ++state.page, order = state.tab === "order", box = $(order ? "order" : "report");
  for (const [id, on] of [["r-week", state.kind === "week"], ["r-month", state.kind === "month"], ["r-this", state.which === "this"], ["r-last", state.which === "last"]]) $(id).ariaPressed = String(on);
  $("out").hidden = true; box.replaceChildren(el("p", {}, w("thinking"))); delete $("report").dataset.net;
  const r = await call("report", { kind: order ? "week" : state.kind, which: order ? "this" : state.which }).catch(() => null);
  if (page !== state.page || r?.stale) return;
  if (!r?.ok) return void box.replaceChildren(el("p", {}, w(!r ? "error" : r.why === "NOT_ALLOWED" ? "notAllowed" : "bad")));
  if (order) box.replaceChildren(r.orders ? card(w("orders"), orderList(r, 99)) : el("p", {}, w("notAllowed"))); else { drawReport(r); $("out").hidden = !r.canExport; }
}
$("r-week").onclick = () => { state.kind = "week"; load(); }; $("r-month").onclick = () => { state.kind = "month"; load(); }; $("r-this").onclick = () => { state.which = "this"; load(); }; $("r-last").onclick = () => { state.which = "last"; load(); };
$("print").onclick = () => { document.querySelectorAll("#report details").forEach((d) => (d.open = true)); print(); };
$("save").onclick = async () => { const r = await call("csv", { kind: state.kind, which: state.which }); if (r.ok) saveFile(r.text, `practice-report-${state.kind}.csv`); };

// ---- settings
function banner() {
  $("practice").textContent = w("practice") + (state.shopId === "checked" ? " " + w("clock", { t: new Date(CHECKED_NOW + 19800000).toISOString().slice(0, 16).replace("T", " ") }) : clock ? " " + w("clock", { t: clockText.replace("T", " ") }) : "");
}
function labels() {
  document.documentElement.lang = { hi: "hi", hg: "hi-Latn", bn: "bn" }[lang()] ?? "en";
  for (const e of document.querySelectorAll("[data-l]")) e.textContent = w(e.dataset.l);
  $("text").placeholder = w("type"); $("text").ariaLabel = w("type");
  drawTest(); drawReady();
  banner();
}
function tab(name) {
  quiet(); if (voice.state !== "idle") voice.cancel();
  state.tab = name;
  for (const t of ["tara", "report", "order"]) { $("s-" + t).hidden = t !== name; $("t-" + t).ariaPressed = String(t === name); }
  if (name !== "tara") load();
}
for (const t of ["tara", "report", "order"]) $("t-" + t).onclick = () => tab(t);
async function change() {
  // Everything about the old shop or person leaves the screen first.
  banner(); freshChat(); drawTest(); state.page++; $("report").replaceChildren(); $("order").replaceChildren(); $("out").hidden = true;
  const epoch = state.epoch, r = await call("setup", { shopId: state.shopId, role: state.role, lang: state.lang, clock });
  if (epoch !== state.epoch) return;
  state.model = r.model;
  if (!$("shop").options.length) for (const [id, name] of r.shops) $("shop").append(el("option", { value: id }, name));
  $("shop").value = state.shopId;
  if (state.tab !== "tara") load();
  document.body.dataset.ready = "1";
}
$("shop").onchange = (e) => { state.shopId = e.target.value; change(); };
$("role").onchange = (e) => { state.role = e.target.value; change(); };
$("lang").onchange = (e) => { quiet(); state.lang = e.target.value; labels(); if (voice.state !== "idle") voice.cancel(); if ($("chat").querySelector(".examples")) freshChat(); if (state.tab !== "tara") load(); };

if (myTest.on && start === "tara") state.shopId = "checked"; // a reload in the middle of a test goes on with it
$("title").textContent = document.title; labels(); tab(start); change();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").then(() => navigator.serviceWorker.ready).then(() => { $("foot").textContent = w("offlineReady"); }).catch(() => {});
