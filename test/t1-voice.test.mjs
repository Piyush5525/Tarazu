// Simulated microphone events only. No real speech was recognised here.
import assert from "node:assert/strict";
import test from "node:test";
import { MAX_LISTEN_MS, MAX_WORK_MS, Speaker, Voice, browserEngine, review, spoken } from "../backend/tara/voice.js";

const clock = () => { let id = 0; const q = new Map(); return { setTimeout: (f, ms) => (q.set(++id, { f, ms }), id), clearTimeout: (i) => q.delete(i), fire(ms) { for (const [i, t] of [...q]) if (t.ms === ms) { q.delete(i); t.f(); } } }; };
function setup(state = "ready") {
  const log = [], runs = [], timers = clock();
  const engine = { id: "scripted", available: async () => state, listen: (lang, on) => { const run = { lang, on, stopped: 0, cancelled: 0, stop() { this.stopped++; }, cancel() { this.cancelled++; } }; runs.push(run); return run; } };
  const v = new Voice({ engine, timers, onChange: (x) => log.push(x.state) });
  return { v, log, runs, timers };
}
test("speak, stop, check the text; nothing is asked by itself", async () => {
  const { v, log, runs } = setup();
  await v.start("hg"); assert.equal(v.state, "listening");
  v.stop(); assert.equal(v.state, "working"); assert.equal(runs[0].stopped, 1);
  runs[0].on.heard("aaj kitni sale hui", { confidence: 0.9 });
  assert.deepEqual([v.state, v.text, v.unsure], ["review", "aaj kitni sale hui", false]);
  assert.deepEqual(log, ["starting", "listening", "working", "review"]);
  assert.equal(runs[0].cancelled, 1); // microphone let go
});
test("double taps open one microphone", async () => {
  const { v, runs } = setup();
  await Promise.all([v.start("en"), v.start("en"), v.start("en")]); await v.start("en");
  assert.equal(runs.length, 1); v.stop(); v.stop(); assert.equal(runs[0].stopped, 1);
});
test("cancel drops everything that arrives later", async () => {
  const { v, runs } = setup();
  await v.start("en"); v.cancel(); assert.equal(runs[0].cancelled, 1);
  runs[0].on.heard("old words", {}); runs[0].on.failed("failed"); runs[0].on.ended();
  assert.deepEqual([v.state, v.text], ["idle", ""]);
  await v.start("hi"); runs[0].on.heard("old words", {}); assert.equal(v.state, "listening");
  runs[1].on.heard("आज कितनी बिक्री हुई", {}); assert.equal(v.text, "आज कितनी बिक्री हुई");
});
test("cancel while the language is still being checked", async () => {
  const { v, runs } = setup(), p = v.start("en"); v.stop(); await p;
  assert.equal(v.state, "idle"); assert.equal(runs.length, 0);
});
test("denied, no microphone, missing language, needs download, failed start", async () => {
  for (const code of ["denied", "noMic", "failed"]) { const { v, runs } = setup(); await v.start("en"); runs[0].on.failed(code); runs[0].on.ended(); assert.deepEqual([v.state, v.why], ["failed", code]); }
  for (const [s, why] of [["none", "missing"], ["needsDownload", "needsDownload"]]) { const { v, runs } = setup(s); await v.start("hi"); assert.deepEqual([v.state, v.why, runs.length], ["failed", why, 0]); }
  const a = setup(); a.v.engine.available = async () => { throw Error("x"); }; await a.v.start("en"); assert.equal(a.v.why, "missing");
  const b = setup(); b.v.engine.listen = () => { throw Error("x"); }; await b.v.start("en"); assert.equal(b.v.why, "failed");
});
test("silence, a stuck engine and a very long recording all end", async () => {
  const a = setup(); await a.v.start("en"); a.runs[0].on.ended(); assert.equal(a.v.why, "silence");
  const b = setup(); await b.v.start("en"); b.timers.fire(MAX_LISTEN_MS); assert.equal(b.v.state, "working"); b.timers.fire(MAX_WORK_MS); assert.deepEqual([b.v.state, b.v.why, b.runs[0].cancelled], ["failed", "slow", 1]);
  const c = setup(); c.v.engine.available = () => new Promise(() => {}); c.v.start("en"); await 0; c.timers.fire(MAX_WORK_MS); assert.equal(c.v.why, "slow");
});
test("odd results are not offered as a question", () => {
  assert.equal(review("", "en").problem, "silence"); assert.equal(review(" … ", "en").problem, "silence"); assert.equal(review(null, "hi").problem, "silence");
  assert.equal(review("haan haan haan haan haan", "hg").problem, "repeated"); assert.equal(review("ka maal ka maal ka maal", "hg").problem, "repeated");
  assert.equal(review("আজ কত বিক্রি", "hi").problem, "script"); assert.equal(review("今日の売上", "en").problem, "script"); assert.equal(review("आज की बिक्री", "en").problem, "script");
  assert.equal(review("word ".repeat(90) + "x", "en").problem, "tooLong");
  assert.equal(review("Red Bull 250 ml ka stock", "hg", { confidence: 0.95 }).unsure, true);
  assert.equal(review("today sales", "en", { confidence: 0.3 }).unsure, true);
});
test("the browser engine refuses anything that would leave the phone", async () => {
  class Cloud { start() { throw Error("must not start"); } }
  assert.equal(await browserEngine({ SpeechRecognition: Cloud }).available("en"), "none");
  assert.equal(await browserEngine({}).available("en"), "none");
  const made = [];
  class Local { constructor() { made.push(this); } get processLocally() { return this.p ?? false; } set processLocally(x) { this.p = x; } start() { this.started = true; } stop() {} abort() {} static available(o) { Local.asked = o; return Promise.resolve(Local.answer); } }
  const e = browserEngine({ SpeechRecognition: Local });
  for (const [a, b] of [["available", "ready"], ["downloadable", "needsDownload"], ["downloading", "needsDownload"], ["unavailable", "none"]]) { Local.answer = a; assert.equal(await e.available("hg"), b); }
  assert.deepEqual(Local.asked, { langs: ["hi-IN"], processLocally: true });
  e.listen("hi", { heard() {}, failed() {}, ended() {} }); assert.equal(made[0].processLocally, true); assert.equal(made[0].started, true);
  let code; e.listen("hi", { heard() {}, failed: (c) => (code = c), ended() {} }); made[1].onerror({ error: "network" }); assert.equal(code, "missing");
});
test("spoken replies: only a voice stored here, and it stops when told", () => {
  const said = []; let cancels = 0; class U { constructor(t) { this.text = t; } }
  const synth = { voices: [{ lang: "hi-IN", localService: false, name: "cloud" }], getVoices() { return this.voices; }, speak: (u) => said.push(u), cancel: () => cancels++ };
  const s = new Speaker(synth, U);
  assert.equal(s.say("नमस्ते", "hi"), false); assert.equal(said.length, 0);
  synth.voices.push({ lang: "hi_IN", localService: true, name: "local" }, { lang: "en-US", localService: true, name: "en" });
  assert.equal(s.say("नमस्ते", "hi"), true); assert.equal(said[0].voice.name, "local"); assert.equal(s.voice("en").name, "en"); assert.equal(s.voice("bn"), null);
  let done = 0; s.say("one", "en", () => done++); const first = said.at(-1); s.say("two", "en"); first.onend(); assert.equal(s.speaking, true); assert.equal(done, 0);
  s.stop(); assert.equal(s.speaking, false); assert.ok(cancels >= 3);
  assert.equal(new Speaker(undefined, undefined).say("x", "en"), false);
  assert.equal(spoken("Net sales: ₹1,234.50.", "en"), "Net sales: 1234 rupees 50 paise.");
});
test("what the phone can do is told apart for each language, and looking installs nothing", async () => {
  let installs = 0; const states = { "en-IN": "available", "hi-IN": "downloadable", "bn-IN": "unavailable" };
  class R { get processLocally() { return true; } static async available(o) { assert.equal(o.processLocally, true); return states[o.langs[0]]; } static async install() { installs++; return true; } }
  const e = browserEngine({ SpeechRecognition: R });
  assert.deepEqual([await e.state("en"), await e.state("hi"), await e.state("hg"), await e.state("bn")], ["ready", "needsDownload", "needsDownload", "noLanguage"]);
  states["hi-IN"] = "downloading"; assert.equal(await e.state("hi"), "downloading"); states["hi-IN"] = "something new"; assert.equal(await e.state("hi"), "unknown");
  R.available = async () => { throw Error("x"); }; assert.equal(await e.state("en"), "unknown");
  R.available = () => new Promise(() => {}); assert.equal(await e.state("en", { timeoutMs: 5 }), "unknown");
  assert.equal(await browserEngine({}).state("en"), "noBrowser"); assert.equal(installs, 0);
});
test("setting up: only when called, on the device only, and a refusal is no crash", async () => {
  const calls = []; let reply = async () => true;
  class R { get processLocally() { return true; } static async available() { return "downloadable"; } static install(o) { calls.push(o); return reply(); } }
  const e = browserEngine({ SpeechRecognition: R }); assert.equal(await e.install("hg"), true); assert.deepEqual(calls, [{ langs: ["hi-IN"], processLocally: true }]);
  reply = async () => false; assert.equal(await e.install("en"), false); reply = async () => { throw Error("NotAllowedError"); }; assert.equal(await e.install("en"), false); reply = () => { throw Error("x"); }; assert.equal(await e.install("en"), false);
});
test("a phone without the speech file is not told that the microphone was refused", () => {
  let r; class R { constructor() { r = this; } get processLocally() { return this.p ?? false; } set processLocally(v) { this.p = v; } start() {} stop() {} abort() {} static async available() { return "available"; } }
  const got = [], e = browserEngine({ SpeechRecognition: R }), listen = () => e.listen("en", { heard() {}, failed: (c) => got.push(c), ended() {} });
  for (const error of ["service-not-allowed", "not-allowed"]) { listen(); r.onerror({ error }); } assert.deepEqual(got, ["missing", "denied"]); assert.equal(r.processLocally, true);
});
test("speaking voice: stored, online only, none, no browser part", () => {
  const S = (list) => new Speaker({ getVoices: () => list }, class {});
  assert.equal(S([{ lang: "hi-IN", localService: true }]).state("hg"), "stored"); assert.equal(S([{ lang: "hi-IN", localService: false }]).state("hi"), "onlineOnly"); assert.equal(S([{ lang: "en-US", localService: true }]).state("bn"), "none");
  assert.equal(new Speaker(null, null).state("en"), "noBrowser");
});
