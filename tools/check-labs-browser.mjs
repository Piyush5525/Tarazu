// Drives the built Tara and report labs in real, hidden Chrome with its own empty
// profile. Microphone events are simulated. Not a phone test, not a speech test.
//   npm run check:labs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME ?? ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
if (!CHROME) throw Error("Chrome not found. Set CHROME to its path.");
const work = mkdtempSync(join(tmpdir(), "tarazu-labs-")), pictures = process.env.PICTURES, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lines = []; let failed = 0;
const check = (name, good, detail) => { if (!good) failed++; lines.push((good ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : "  " + JSON.stringify(detail))); };
const note = (name, detail) => lines.push("NOTE " + name + "  " + JSON.stringify(detail));
function serve(lab) {
  const types = { html: "text/html; charset=utf-8", js: "text/javascript", json: "application/json" };
  const s = createServer((q, r) => { const f = join(".labs", lab, q.url.split("?")[0] === "/" ? "index.html" : q.url.split("?")[0]); if (!existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "Content-Type": types[f.split(".").at(-1)] ?? "", "Cache-Control": "no-cache" }).end(readFileSync(f)); });
  return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s)));
}
async function chrome() {
  const dir = mkdtempSync(join(work, "profile-")), downloads = join(dir, "dl"); mkdirSync(downloads);
  const p = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + dir, "--no-first-run", "--disable-background-networking", "--disable-component-update", "--deny-permission-prompts", "about:blank"], { stdio: "ignore" });
  let port; for (let i = 0; i < 80 && !port; i++) { await sleep(150); try { port = readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {} }
  const ws = new WebSocket((await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const waiting = new Map(), b = { errors: [], urls: new Set(), downloads };
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) return waiting.get(m.id)?.(m); if (m.method === "Runtime.exceptionThrown") b.errors.push(m.params.exceptionDetails.exception?.description); if (m.method === "Network.requestWillBeSent") b.urls.add(m.params.request.url); };
  b.cmd = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  b.run = async (js) => { const r = await b.cmd("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw Error(js + " " + r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  b.until = async (js, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(25)) if (await b.run(js)) return true; throw Error("Timed out: " + js); };
  for (const m of ["Runtime.enable", "Page.enable", "Network.enable"]) await b.cmd(m);
  await b.cmd("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  await b.cmd("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  await b.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `window.$=(i)=>document.getElementById(i);window.mics=0;if(navigator.mediaDevices){const g=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=function(...a){mics++;return g.apply(this,a)}}
    if(sessionStorage.fakeMic)window.testEngine={id:"scripted",runs:[],available:async()=>sessionStorage.fakeMic,listen(lang,on){const r={lang,on,stopped:0,cancelled:0,stop(){this.stopped++},cancel(){this.cancelled++}};this.runs.push(r);return r}}
    if(sessionStorage.fakeSpeech){window.speech={installs:[],starts:0,constructed:[]};const F=()=>JSON.parse(sessionStorage.fakeSpeech);window.SpeechRecognition=class{constructor(){speech.constructed.push(this)}get processLocally(){return this.p??false}set processLocally(v){this.p=v}start(){speech.starts++;const e=F().error;if(e)setTimeout(()=>{this.onerror?.({error:e});this.onend?.()},20)}stop(){}abort(){}static async available(o){const v=F().states[o.langs[0]];if(v==="throws")throw Error("x");return v}static async install(o){speech.installs.push({...o,tap:navigator.userActivation.isActive});const f=F();if(f.install)f.states[o.langs[0]]="available";sessionStorage.fakeSpeech=JSON.stringify(f);return !!f.install}}}` });
  b.load = async (url) => { await b.cmd("Page.navigate", { url }); await b.until(`document.readyState==="complete"&&!!window.$&&!!$("shop")&&document.body.dataset.ready==="1"`); };
  b.set = (what, value) => b.run(`$("${what}").value=${JSON.stringify(value)};$("${what}").dispatchEvent(new Event("change"))`);
  b.shop = async (id) => { await b.set("shop", id); await b.until(`!document.querySelector("#chat .tara")`); };
  b.ask = async (q) => { const n = await b.run(`document.querySelectorAll("#chat .tara:not(.wait)").length`); await b.run(`$("text").value=${JSON.stringify(q)};$("ask").click()`); await b.until(`document.querySelectorAll("#chat .tara:not(.wait)").length>${n}`); return b.last(); };
  b.last = () => b.run(`(()=>{const c=[...document.querySelectorAll("#chat .tara:not(.wait)")].at(-1);return {kind:c.dataset.kind,text:c.innerText,figures:JSON.parse(c.dataset.figures??"null"),query:JSON.parse(c.dataset.query??"null"),buttons:[...c.querySelectorAll("button")].map(x=>x.textContent)}})()`);
  b.tap = (text, inside = "body") => b.run(`(()=>{const x=[...document.querySelectorAll(${JSON.stringify(inside)}+" button")].filter(e=>e.textContent.trim()===${JSON.stringify(text)}).at(-1);if(!x)throw Error("no button "+${JSON.stringify(text)});x.click()})()`);
  b.report = async (kind, which = "this") => { await b.run(`$("r-${kind}").click();$("r-${which}").click()`); await b.until(`$("report").dataset.net!==undefined&&$("report").dataset.kind==="${kind}"&&$("report").dataset.which==="${which}"`); return b.run(`({...$("report").dataset,text:$("report").innerText})`); };
  b.picture = async (name) => { if (!pictures) return; const r = await b.cmd("Page.captureScreenshot", { captureBeyondViewport: true, format: "png" }); writeFileSync(join(pictures, name + ".png"), Buffer.from(r.result.data, "base64")); };
  b.close = async () => { await Promise.race([b.cmd("Browser.close"), sleep(2000)]); p.kill(); };
  return b;
}
const at = "?at=2026-12-25T19:30", stored = `(async()=>JSON.stringify([localStorage.length,(await indexedDB.databases()).length,document.cookie]))()`;

async function taraLab() {
  const server = await serve("t1"), url = `http://127.0.0.1:${server.address().port}/`, b = await chrome();
  await b.load(url + at);
  // The hand-checked shops, in each language, on the real screen
  await b.shop("example");
  const day = {};
  for (const [l, q] of [["en", "How much did I sell today?"], ["hi", "आज कितनी बिक्री हुई?"], ["hg", "Aaj kitni sale hui?"]]) { const a = await b.ask(q); day[l] = a.text.split("\n")[0]; check("example shop, " + l + ": ₹160 net of ₹180 sold", a.figures?.net === 16000 && a.figures.gross === 18000 && /₹160[.।]/.test(a.text), day[l]); }
  for (const [l, q] of [["en", "How much cash came in today?"], ["hi", "आज कैश कितना आया?"], ["hg", "Aaj cash kitna aaya?"]]) check("example shop, " + l + ": cash 90 in, 20 back, 70 left", (({ cashIn, cashOut, cashNet }) => [cashIn, cashOut, cashNet].join())((await b.ask(q)).figures) === "9000,2000,7000");
  check("example shop: stock 42, dues ₹30, profit ₹64", (await b.ask("How many namkeen packets are left?")).figures.usable.namkeen === 42 && (await b.ask("How much do customers owe me?")).figures.outstanding === 3000 && (await b.ask("What is today's profit?")).figures.profit === 6400);
  await b.ask("Is hafte kitni sale hui?"); await b.tap("Hafte ki report kholein", "#chat");
  await b.until(`$("report").dataset.net!==undefined`);
  const w = await b.run(`({...$("report").dataset})`);
  check("example shop: Tara's button opens the same week, same figures", w.net === "16000" && w.money === "[7000,6000]" && w.profit === "6400" && w.dues === "3000" && w.kind === "week", w);
  await b.run(`$("t-tara").click()`); await b.shop("check");
  for (const [q, want] of [["How much did I sell this week?", 43000], ["इस हफ्ते कितनी बिक्री हुई?", 43000], ["Is hafte kitni sale hui?", 43000], ["How much did I sell this month?", 113000], ["इस महीने कितनी बिक्री हुई?", 113000], ["Is mahine kitni sale hui?", 113000]]) check("paper-check shop: " + q, (await b.ask(q)).figures?.net === want);
  await b.run(`$("t-report").click()`);
  const week = await b.report("week"), month = await b.report("month");
  check("paper-check shop: report screen, week ₹430 and profit ₹90; month ₹1,130 and profit ₹310; dues ₹70", week.net === "43000" && week.profit === "9000" && month.net === "113000" && month.profit === "31000" && month.dues === "7000");
  check("paper-check shop: ₹120 of sales without a cost is said on the screen", /₹120/.test(week.text));
  await b.run(`$("t-tara").click()`);

  // Talk, choices, follow-ups
  await b.shop("practice");
  let a = await b.ask("kitni sale hogi ab tak?");
  check("asks: actual so far or expected total", a.kind === "ask" && /Ab tak ki actual sale, ya aaj ki expected total sale/.test(a.text), a.buttons);
  const n = await b.run(`document.querySelectorAll("#chat .tara").length`); await b.tap("Expected total", "#chat"); await b.until(`document.querySelectorAll("#chat .tara:not(.wait)").length>${n}`);
  a = await b.last(); check("the tapped choice gives the estimate, apart from what is sold", a.query.metric === "forecastToday" && a.figures.total >= a.figures.soFar && /andaza/i.test(a.text), a.figures);
  await b.ask("How much did I sell today?"); await b.ask("And yesterday?"); a = await b.ask("Only cash?");
  check("today → And yesterday? → Only cash?", a.query.period === "yesterday" && a.query.way === "cash" && /24 Dec 2026/.test(a.text), a.text.split("\n")[0]);
  a = await b.ask("maggi 70 g kitna order karna chahiye"); check("order suggestion shows its sums", /Bechne layak stock/.test(a.text) && /order nahi karti/.test(a.text), a.text.split("\n").slice(0, 3).join(" "));
  a = await b.ask("add 10 maggi"); check("refuses to change stock and names the screen", a.kind === "refuse" && /stock screen/.test(a.text));
  a = await b.ask('<img src=x onerror="window.bad=1"> kitni sale'); check("typed HTML stays text", (await b.run("window.bad")) !== 1 && !(await b.run(`!!document.querySelector("#chat img")`)));
  await b.picture("t1-chat");
  await b.run(`$("text").value="aaj kitni sale hui";$("ask").click();$("shop").value="second";$("shop").dispatchEvent(new Event("change"))`); await sleep(1500);
  check("an answer for the old shop never appears in the new one", (await b.run(`document.querySelectorAll("#chat .tara").length`)) === 0);
  check("the talk does not carry over to the other shop", (await b.ask("only cash?")).query?.period === "today");
  await b.set("role", "helper"); await b.until(`!document.querySelector("#chat .tara")`);
  a = await b.ask("How much profit did I make today?"); check("helper: no profit", a.kind === "notAllowed" && a.figures === null && !/₹/.test(a.text), a.text.split("\n")[0]);
  await b.run(`$("t-report").click()`); const h = await b.report("month"); check("helper: report without profit, cost or export", h.profit === "" && /Only the owner|सिर्फ मालिक|sirf malik/.test(h.text) && (await b.run(`$("out").hidden`)));
  await b.run(`$("t-tara").click()`); await b.set("role", "owner");

  // Voice: this Chrome as it is, then simulated events
  check("typing never touched the microphone", (await b.run("mics")) === 0);
  await b.set("lang", "en"); await b.run(`$("mic").click()`);
  await b.until(`/cannot turn speech|after downloading|not allowed|No microphone|heard nothing|did not work/.test($("voice").textContent)`, 20000).catch(() => {});
  note("this Chrome's own speech", await b.run(`$("voice").innerText`));
  check("without speech on the device: explained, typing still works", (await b.ask("How much did I sell today?")).kind === "answer");
  await b.run(`sessionStorage.fakeMic="ready"`); await b.load(url + at); await b.shop("example");
  await b.run(`$("mic").click()`); check("automatic language: asks which language to listen for", (await b.run(`document.querySelectorAll("#voice button").length`)) === 3);
  await b.set("lang", "hg"); await b.run(`$("mic").click();$("mic").click()`); await b.until(`testEngine.runs.length===1`);
  await b.until(`/Ab bolein/.test($("voice").textContent)`); await b.tap("Bol diya", "#voice");
  await b.run(`testEngine.runs[0].on.heard("aaj kitni sale hui",{confidence:.9})`);
  check("heard words wait in the box; nothing is asked by itself", (await b.run(`$("text").value`)) === "aaj kitni sale hui" && (await b.run(`document.querySelectorAll("#chat .me").length`)) === 0);
  await b.picture("t1-review");
  await b.run(`$("text").value="aaj cash kitna aaya";$("ask").click()`); await b.until(`!!document.querySelector("#chat .tara:not(.wait)")`);
  check("the corrected words are what is asked", (await b.last()).figures.cashIn === 9000);
  await b.run(`$("mic").click()`); await b.until(`testEngine.runs.length===2`); await b.run(`testEngine.runs[1].on.failed("denied")`);
  check("microphone denied: said plainly, typing works", /anumati nahi/.test(await b.run(`$("voice").textContent`)) && (await b.ask("aaj kitni sale hui")).figures.net === 16000);
  await b.run(`$("mic").click()`); await b.until(`testEngine.runs.length===3`); await b.shop("check"); await b.run(`testEngine.runs[2].on.heard("purani baat",{})`);
  check("changing shop closes the microphone and drops late words", (await b.run(`testEngine.runs[2].cancelled`)) === 1 && (await b.run(`$("text").value`)) === "");
  a = await b.ask("aaj kitni sale hui"); await b.tap("Sunein", "#chat"); await sleep(200);
  note("Listen button on this computer", { voices: await b.run(`speechSynthesis.getVoices().map(v=>v.lang+(v.localService?" stored":" online"))`), shown: (await b.last()).text.split("\n").at(-1) });

  await voicePanel(b, url);
  await ownTest(b, url);
  await b.run(`sessionStorage.fakeMic="ready"`); await b.load(url + at); await b.set("lang", "hg"); await b.shop("check");

  // Layout, privacy, offline
  check("fits a 360 px phone", await b.run(`document.documentElement.scrollWidth<=360`));
  check("buttons are at least 44 px high", await b.run(`[...document.querySelectorAll("button")].filter(x=>x.offsetParent&&!x.classList.contains("link")).every(x=>x.offsetHeight>=44)`));
  check("nothing is stored: no shop data, no sound", (await b.run(stored)) === '[0,0,""]');
  await b.until(`caches.keys().then(k=>k.length>0&&!!navigator.serviceWorker.controller||!!navigator.serviceWorker.ready)`); await b.load(url + at);
  server.closeAllConnections(); server.close(); const t = Date.now(); await b.load(url + at); await b.shop("example");
  check("offline restart: typed answers still work", (await b.ask("Aaj kitni sale hui?")).figures.net === 16000, { ms: Date.now() - t });
  await b.shop("practice"); check("offline restart: estimates still work", (await b.ask("what should I order")).figures.order && true);
  // Speed: local typed text only
  const times = []; for (const q of ["How much did I sell today?", "आज कैश कितना आया?", "Aaj kitna munafa hua?", "Which items are running low?", "What should I order tomorrow?", "is mahine kitni sale hui", "maggi 70 g ka stock", "How much did I sell this week?"]) for (let i = 0; i < 3; i++) { await b.ask(q); times.push(await b.run("lastMs")); }
  times.sort((x, y) => x - y); note("typed question to answer on this computer, ms", { middle: Math.round(times[times.length >> 1]), slowest: Math.round(times.at(-1)), questions: times.length });
  check("only this computer was contacted", [...b.urls].every((u) => u.startsWith(url) || /^(blob|data|about):/.test(u)));
  check("Tara lab: no script errors", !b.errors.length, b.errors);
  await b.close();
}
/** Every speech state here is made up by a stand-in for Chrome's speech part. No sound, no download, no real recogniser. */
async function voicePanel(b, url) {
  const open = async () => { await b.set("lang", "en"); await b.run(`$("ready").open=true`); await b.until(`document.querySelectorAll("#readylist .card").length===3`); return b.run(`[...document.querySelectorAll("#readylist .card")].map(c=>[c.dataset.lang,c.dataset.listen,c.dataset.talk,c.innerText])`); };
  await b.run(`delete sessionStorage.fakeMic`); await b.run(`delete sessionStorage.fakeSpeech`); await b.load(url + at); check("voice panel: closed at first, nothing is looked up", (await b.run(`document.querySelectorAll("#readylist .card").length`)) === 0);
  const real = await open(); note("this Chrome's real state, per language (listening, speaking); nothing was downloaded", real.map((r) => r.slice(0, 3).join(" ")));
  check("voice panel: listening and speaking are told apart, with what to do", real.every((r) => /Listening/.test(r[3]) && /Speaking/.test(r[3]) && /What you can do/.test(r[3]))); await b.picture("t1-voice-panel");
  const fake = async (o) => { await b.run(`sessionStorage.fakeSpeech=${JSON.stringify(JSON.stringify(o))}`); await b.load(url + at); };
  await fake({ states: { "en-IN": "downloadable", "hi-IN": "unavailable", "bn-IN": "throws" }, install: true });
  let p = await open(); check("simulated: needs set-up, not supported, could not be checked", p.map((r) => r[1]).join() === "needsDownload,noLanguage,unknown", p.map((r) => r[1]));
  check("simulated: only the language that can be set up has the button", (await b.run(`[...document.querySelectorAll("#readylist .card")].map(c=>[...c.querySelectorAll("button")].map(x=>x.textContent).join()).join("|")`)) === "Set up listening||Check again");
  await b.run(`$("mic").click()`); await b.until(`/after downloading/.test($("voice").textContent)`); check("simulated: Speak without a speech file starts neither listening nor a download", await b.run(`speech.starts===0&&speech.installs.length===0`));
  await b.tap("Set up listening", "#readylist"); check("simulated: the first tap only explains", (await b.run(`speech.installs.length`)) === 0 && /Google/.test(await b.run(`$("readylist").innerText`)));
  await b.tap("Not now", "#readylist"); check("simulated: Not now fetches nothing", (await b.run(`speech.installs.length`)) === 0);
  await b.tap("Set up listening", "#readylist");
  const spot = await b.run(`(()=>{const x=[...document.querySelectorAll("#readylist button")].find(e=>/^Yes/.test(e.textContent));x.scrollIntoView({block:"center"});const r=x.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  for (const type of ["mousePressed", "mouseReleased"]) await b.cmd("Input.dispatchMouseEvent", { type, x: spot[0], y: spot[1], button: "left", clickCount: 1 });
  await b.until(`document.querySelector('#readylist [data-lang=en]')?.dataset.listen==="ready"`);
  check("simulated: Yes asks once, on the device only, straight from the tap", (await b.run(`JSON.stringify(speech.installs)`)) === '[{"langs":["en-IN"],"processLocally":true,"tap":true}]');
  await fake({ states: { "en-IN": "downloadable", "hi-IN": "downloading", "bn-IN": "unavailable" }, install: false }); p = await open(); check("simulated: a running download is shown", p[1][1] === "downloading");
  await b.tap("Set up listening", "#readylist"); await b.tap("Yes, let Chrome fetch it", "#readylist"); await b.until(`/did not set it up/.test($("readylist").innerText)`); check("simulated: set-up refused is said, typing works", (await b.ask("How much did I sell today?")).kind === "answer");
  for (const [error, text] of [["not-allowed", /not allowed/], ["service-not-allowed", /without sending sound/], ["network", /without sending sound/], ["audio-capture", /No microphone/]]) {
    await fake({ states: { "en-IN": "available", "hi-IN": "available", "bn-IN": "available" }, error }); await b.set("lang", "en"); await b.run(`$("mic").click()`); await b.until(`speech.starts===1&&!$("voice").hidden&&!/Getting ready|Listening/.test($("voice").textContent)`);
    const said = await b.run(`$("voice").textContent`); check(`simulated: ${error} is told rightly, on the device only, typing works`, text.test(said) && (await b.run(`speech.constructed.every(x=>x.processLocally===true)`)) && (await b.ask("How much did I sell today?")).kind === "answer", said);
  }
  await fake({ states: { "en-IN": "available", "hi-IN": "available", "bn-IN": "available" } }); await b.set("lang", "en"); await b.run(`$("mic").click()`); await b.until(`/Speak now/.test($("voice").textContent)`); await b.tap("Cancel", "#voice"); await b.run(`speech.constructed[0].onresult({results:[[{transcript:"late words",confidence:.9}]]})`);
  check("simulated: cancel closes listening and drops late words", (await b.run(`$("voice").hidden&&$("text").value===""`)) && (await b.run(`document.querySelectorAll("#chat .me").length`)) === 0);
  await b.run(`delete sessionStorage.fakeSpeech`);
}
async function ownTest(b, url) {
  await b.load(url + at); await b.set("lang", "en"); await b.run(`$("t-start").click()`); await b.until(`$("shop").value==="checked"&&!!$("t-count")`);
  check("own test: no ready-made questions are shown", !(await b.run(`!!document.querySelector("#chat .examples")`)));
  check("own test: the banner names the shop's own clock", /2026-12-26 20:00/.test(await b.run(`$("practice").textContent`)));
  let a = await b.ask("How much did I sell today?"); check("own test: ₹280 today, the same as on paper", a.figures.net === 28000 && /₹280/.test(await b.run(`$("sheet").textContent`)));
  await b.tap("Correct", "#chat"); a = await b.ask("क्या नहीं बिका?"); await b.tap("Wrong", "#chat"); await b.tap("Needless question", "#chat"); await b.ask('=1+1 "maggi", kitna'); await b.ask("add 10 biscuit"); await b.tap("Refused", "#chat");
  check("own test: marks are counted, the last tap holds", (await b.run(`$("t-count").textContent`)) === "Asked: 4 · Correct: 1 · Wrong: 0 · Needless question: 1 · Refused: 1 · Not marked: 1", await b.run(`$("t-count").textContent`));
  check("own test: buttons at least 44 px and fits a 360 px phone", await b.run(`document.documentElement.scrollWidth<=360&&[...document.querySelectorAll("button,summary")].filter(x=>x.offsetParent&&!x.classList.contains("link")).every(x=>x.offsetHeight>=44)`)); await b.picture("t1-own-test");
  await b.load(url + at); await b.until(`$("shop").value==="checked"`); check("own test: a reload loses nothing", /Asked: 4|पूछे: 4|Pooche: 4/.test(await b.run(`$("t-count").textContent`)));
  await b.set("lang", "en"); await b.tap("Save my results"); let file; for (let i = 0; i < 60 && !file; i++) { await sleep(100); file = readdirSync(b.downloads).find((f) => /^tara-my-test.*csv$/.test(f)); }
  const csv = file ? readFileSync(join(b.downloads, file), "utf8") : ""; check("own test: the file has questions, answers and marks, and no formula", csv.includes("क्या नहीं बिका?") && /,correct\r\n/.test(csv) && /,needless\r\n/.test(csv) && /,refused\r\n/.test(csv) && /,not marked\r\n/.test(csv) && !/(^|,)"?=1/m.test(csv) && !/audio|blob:/i.test(csv));
  await b.tap("Delete my results"); check("own test: deleting needs a second tap", /Asked: 4/.test(await b.run(`$("t-count").textContent`))); await b.tap("Tap again to delete"); check("own test: deleted", /Asked: 0/.test(await b.run(`$("t-count").textContent`)));
  await b.tap("Stop the test"); await b.until(`!!$("t-start")`); check("own test: nothing is left behind", (await b.run(stored)) === '[0,0,""]');
}
async function reportLab() {
  const server = await serve("a1"), url = `http://127.0.0.1:${server.address().port}/`, b = await chrome();
  await b.load(url + at); await b.until(`$("report").dataset.net!==undefined`);
  check("report lab opens on the weekly report", (await b.run(`$("report").dataset.kind`)) === "week");
  await b.set("lang", "en"); await b.until(`$("report").dataset.net!==undefined`);
  await b.picture("a1-week"); const m = await b.report("month");
  for (const part of ["Sales by day", "Money received", "Gross profit, only where the cost is known", "Sold most, by number", "Biggest sales, by money", "Most gross profit", "Finished", "Running low", "Dates coming up", "Not sold for 30 days", "Thrown away or lost", "More stock than 45 days need", "Days the shelf was empty", "Expected sales", "Suggested orders", "may be missing"]) check("monthly report shows: " + part, m.text.includes(part));
  check("a bar for every day", (await b.run(`document.querySelectorAll(".bars button").length`)) === 25);
  await b.picture("a1-month"); check("fits a 360 px phone", await b.run(`document.documentElement.scrollWidth<=360`));
  await b.tap("Save as file"); let file; for (let i = 0; i < 60 && !file; i++) { await sleep(100); file = readdirSync(b.downloads).find((f) => f.endsWith(".csv")); }
  const csv = file ? readFileSync(join(b.downloads, file), "utf8") : ""; check("saved file holds the same net sales", csv.includes(`Net sales (Rs),${Number(m.net) / 100}`) && /Practice data,yes/.test(csv));
  for (const which of ["last"]) for (const kind of ["week", "month"]) check(`last ${kind} opens`, Number((await b.report(kind, which)).net) > 0);
  await b.set("shop", "check"); await b.report("week"); const c = await b.run(`({...$("report").dataset})`), c2 = await b.report("month");
  check("paper-check shop: week ₹430, month ₹1,130", c.net === "43000" && c2.net === "113000");
  await b.set("shop", "empty"); await b.until(`$("report").dataset.net==="0"`); check("new shop: zero sales, no invented estimate", /₹0/.test(await b.run(`$("report").innerText`)));
  await b.set("shop", "practice"); await b.run(`$("t-order").click()`); await b.until(`!!document.querySelector("#order details")`); await b.run(`document.querySelector("#order details").open=true`);
  check("order sums are shown and add up", await b.run(`(()=>{const v=[...document.querySelectorAll("#order details")][0].querySelectorAll("td:last-child"),n=[...v].map(x=>parseFloat(x.textContent.replace(/,/g,"")));return Math.abs(Math.max(0,n[0]+n[1]-n[2]-n[3])-n[4])<0.02&&n[5]>=n[4]})()`)); await b.picture("a1-order");
  await b.cmd("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] }); await b.run(`$("t-report").click()`); await b.report("month"); await b.picture("a1-dark"); await b.cmd("Emulation.setEmulatedMedia", { media: "print", features: [] });
  check("print leaves out the buttons", await b.run(`getComputedStyle(document.querySelector("nav")).display==="none"`)); await b.cmd("Emulation.setEmulatedMedia", { media: "" });
  await b.set("lang", "hi"); await b.report("month"); check("Hindi report fits", await b.run(`document.documentElement.scrollWidth<=360`)); await b.picture("a1-hindi");
  await b.load(url + at); server.closeAllConnections(); server.close(); await b.load(url + at); await b.until(`$("report").dataset.net!==undefined`); check("offline restart: report opens", true);
  check("nothing is stored", (await b.run(stored)) === '[0,0,""]');
  check("report lab: no script errors", !b.errors.length, b.errors);
  await b.close();
}
const crash = (name) => (e) => check(name + " ran to the end", false, e.message);
await Promise.all([taraLab().catch(crash("Tara lab")), reportLab().catch(crash("report lab"))]);
await sleep(500); try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Chrome may still hold a file; it is only a temporary profile */ }
console.log(lines.join("\n") + `\n${lines.filter((l) => l.startsWith("PASS")).length} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
