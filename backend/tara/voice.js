// Tap-to-talk and spoken replies. Speech is only ever turned into editable text;
// nothing is asked until the person taps Ask. No sound is stored.
//
// Engine: { id, state(lang), install(lang), available(lang) -> "ready" | "needsDownload" | "none", listen(lang, on) -> { stop(), cancel() } }
//   on.heard(text, { confidence }), on.failed(code), on.ended()
export const SPEECH_LANG = { en: "en-IN", hi: "hi-IN", hg: "hi-IN", bn: "bn-IN" };
export const MAX_LISTEN_MS = 15000, MAX_WORK_MS = 12000;

/** Chrome's own recogniser, used only when it promises to work inside the phone.
 *  If that promise is missing, there is no voice input: sound never goes to a server. */
export function browserEngine(scope = globalThis) {
  const R = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  return {
    id: "browser-on-device",
    /** ready | needsDownload | downloading | noLanguage | noBrowser | unknown. Asking downloads nothing. */
    async state(lang, { timeoutMs = 8000 } = {}) {
      if (!R || !("processLocally" in R.prototype) || typeof R.available !== "function") return "noBrowser";
      let timer; const late = new Promise((ok) => { timer = setTimeout(() => ok("unknown"), timeoutMs); });
      try { return { available: "ready", downloadable: "needsDownload", downloading: "downloading", unavailable: "noLanguage" }[await Promise.race([R.available({ langs: [SPEECH_LANG[lang]], processLocally: true }), late])] ?? "unknown"; }
      catch { return "unknown"; } finally { clearTimeout(timer); }
    },
    async available(lang) { const s = await this.state(lang); return s === "ready" ? "ready" : s === "needsDownload" || s === "downloading" ? "needsDownload" : "none"; },
    canInstall: !!R && typeof R.install === "function",
    /** Only ever called from the person's own tap. The browser fetches its own speech
     *  file and may ask first. No sound and no question is sent. -> true | false */
    install(lang) {
      try { return Promise.resolve(R.install({ langs: [SPEECH_LANG[lang]], processLocally: true })).then((ok) => ok === true, () => false); }
      catch { return Promise.resolve(false); }
    },
    listen(lang, on) {
      const r = new R();
      r.lang = SPEECH_LANG[lang]; r.processLocally = true; r.continuous = false; r.interimResults = false; r.maxAlternatives = 1;
      if (r.processLocally !== true) throw Error("not on this device");
      r.onresult = (e) => { const a = e.results[e.results.length - 1][0]; on.heard(a.transcript, { confidence: a.confidence }); };
      r.onerror = (e) => on.failed({ "not-allowed": "denied", "service-not-allowed": "missing", // no speech file for this language on the phone
         "audio-capture": "noMic", "no-speech": "silence", "language-not-supported": "missing", network: "missing", aborted: "stopped" }[e.error] ?? "failed");
      r.onend = () => on.ended();
      r.start();
      return { stop: () => r.stop(), cancel: () => r.abort() };
    },
  };
}

/** Is what was heard fit to be shown as a question? Returns { text } or { problem }. */
export function review(heard, lang, { confidence } = {}) {
  const text = String(heard ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return { problem: "silence" };
  const words = text.toLowerCase().split(" "), n = words.length;
  // Recognisers stuck on noise say the same thing again and again.
  if (n >= 4) for (let k = 1; k <= Math.floor(n / 3); k++) if (n % k === 0 && words.every((w, i) => w === words[i % k])) return { problem: "repeated" };
  if (text.length > 300) return { problem: "tooLong" };
  const count = (re) => (text.match(re) ?? []).length, dev = count(/[\u0900-\u097f]/g), ben = count(/[\u0980-\u09ff]/g), lat = count(/[a-z]/gi), all = count(/\p{L}/gu);
  const fits = { en: lat, hi: dev + lat, hg: dev + lat, bn: ben + lat }[lang] ?? 0;
  if (all && fits < all * 0.8) return { problem: "script" };
  return { text, unsure: (confidence > 0 && confidence < 0.6) || /\d/.test(text) }; // numbers are easily misheard: ask to check
}

/** idle -> starting -> listening -> working -> review, or -> failed. */
export class Voice {
  #turn = 0; #run = null; #timer = null;
  constructor({ engine, onChange = () => {}, timers = globalThis }) { this.engine = engine; this.onChange = onChange; this.timers = timers; this.state = "idle"; this.text = ""; this.unsure = false; this.why = null; }
  #set(state, more = {}) { Object.assign(this, { why: null }, more, { state }); this.onChange(this); }
  #clock(ms, fn) { this.timers.clearTimeout(this.#timer); this.#timer = ms ? this.timers.setTimeout(fn, ms) : null; }
  #end(state, more) { this.#turn++; this.#clock(0); const run = this.#run; this.#run = null; try { run?.cancel(); } catch { /* already closed */ } this.#set(state, more); }

  async start(lang) {
    if (["starting", "listening", "working"].includes(this.state)) return; // double tap
    const turn = ++this.#turn, mine = () => turn === this.#turn;
    this.lang = lang; this.#set("starting", { text: "", unsure: false });
    this.#clock(MAX_WORK_MS, () => mine() && this.#end("failed", { why: "slow" }));
    let ready;
    try { ready = await this.engine.available(lang); } catch { ready = "none"; }
    if (!mine()) return;
    if (ready !== "ready") return this.#end("failed", { why: ready === "needsDownload" ? "needsDownload" : "missing" });
    let heard = false;
    try {
      this.#run = this.engine.listen(lang, {
        heard: (t, info) => { if (!mine() || heard) return; heard = true; const r = review(t, lang, info); this.#end(r.problem ? "failed" : "review", r.problem ? { why: r.problem } : { text: r.text, unsure: r.unsure }); },
        failed: (code) => mine() && this.#end("failed", { why: code }),
        ended: () => mine() && !heard && this.#end("failed", { why: "silence" }),
      });
    } catch { return this.#end("failed", { why: "failed" }); }
    if (!mine()) return;
    this.#set("listening");
    this.#clock(MAX_LISTEN_MS, () => mine() && this.stop());
  }
  /** Finished speaking: the microphone closes now, the words may still take a moment. */
  stop() {
    if (this.state === "starting") return this.cancel();
    if (this.state !== "listening") return;
    const turn = this.#turn; this.#set("working");
    this.#clock(MAX_WORK_MS, () => turn === this.#turn && this.#end("failed", { why: "slow" }));
    try { this.#run?.stop(); } catch { this.#end("failed", { why: "failed" }); }
  }
  cancel() { this.#end("idle", { text: "", unsure: false }); }
}

/** Reads an answer aloud, only with a voice that is stored on this device. */
export class Speaker {
  constructor(synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance) { this.synth = synth; this.Utterance = Utterance; this.speaking = false; }
  voice(lang) {
    if (!this.synth || !this.Utterance) return null;
    const want = SPEECH_LANG[lang].toLowerCase(), all = this.synth.getVoices().filter((v) => v.localService === true), code = (v) => v.lang.replace("_", "-").toLowerCase();
    return all.find((v) => code(v) === want) ?? all.find((v) => code(v).startsWith(want.slice(0, 2) + "-") || code(v) === want.slice(0, 2)) ?? null;
  }
  /** stored | onlineOnly | none | noBrowser. An online voice is never used. */
  state(lang) {
    if (!this.synth || !this.Utterance) return "noBrowser";
    if (this.voice(lang)) return "stored";
    return this.synth.getVoices().some((v) => v.lang.slice(0, 2).toLowerCase() === SPEECH_LANG[lang].slice(0, 2)) ? "onlineOnly" : "none";
  }
  say(text, lang, done = () => {}) {
    this.stop();
    const voice = this.voice(lang);
    if (!voice) return false;
    const u = new this.Utterance(text); u.voice = voice; u.lang = voice.lang;
    this.now = u; this.speaking = true;
    u.onend = u.onerror = () => { if (this.now === u) { this.speaking = false; this.now = null; done(); } };
    this.synth.speak(u);
    return true;
  }
  stop() { this.now = null; this.speaking = false; this.synth?.cancel(); }
}
/** Written answers read badly aloud: money in words the voice knows, no brackets. */
export const spoken = (text, lang) => text.replace(/−/g, lang === "en" ? "minus " : lang === "hi" ? "माइनस " : "minus ").replace(/₹([\d,]+)(?:\.(\d\d))?/g, (_, r, p) => { const w = { en: ["rupees", "paise"], hi: ["रुपये", "पैसे"], hg: ["rupaye", "paise"], bn: ["টাকা", "পয়সা"] }[lang]; return `${r.replaceAll(",", "")} ${w[0]}${p && +p ? ` ${+p} ${w[1]}` : ""}`; }).replace(/[()]/g, ", ").replace(/\s+,/g, ",");
