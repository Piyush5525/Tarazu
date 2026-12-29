/* Tara's window and voice. Her answers come from the read-only assistant in tara/brain.js, through Book.ask. Nothing is sent over the internet.
   She can open a screen, but never adds, sells or deletes. */
/* Her mark: the beam and stem of a balance, drawn as a voice. It also reads as the letter T. */
const taraMark = '<svg class="mk" viewBox="0 0 64 64" aria-hidden="true"><g class="bm"><path d="M15 25Q32 16.500 49 25"/><path class="v1" d="M17 33v7"/><path class="v2" d="M47 33v7"/></g><path class="v3" d="M24.500 32v13"/><path class="v4" d="M39.500 32v13"/><path class="v5" d="M32 21v29"/></svg>';

/* ---------- understanding ---------- */
const HI = [['कितन', 'kitn'], ['बिक्री', 'sale'], ['सेल', 'sale'], ['बिक', 'bik'], ['आज', 'aaj'], ['कल', 'kal'], ['के लिए', 'ke liye'], ['ख़त्म', 'khatam'], ['खत्म', 'khatam'], ['कम', 'low'], ['मंगवा', 'mangwa'], ['मँगवा', 'mangwa'], ['एक्सपायर', 'expire'], ['सबसे', 'sabse'], ['हफ्त', 'week'], ['हफ़्त', 'week'], ['महीन', 'month'], ['उधार', 'udhaar'], ['मुनाफ', 'profit'], ['प्रॉफिट', 'profit'], ['स्टॉक', 'stock'], ['स्कैन', 'scan'], ['खोल', 'open'], ['बिल', 'bill'], ['धन्यवाद', 'thanks'], ['शुक्रिया', 'thanks'], ['दूध', 'milk'], ['आटा', 'flour'], ['चीनी', 'sugar'], ['नमक', 'salt'], ['दाल', 'dal'], ['चाय', 'tea'], ['तेल', 'oil'], ['साबुन', 'soap'], ['बिस्कु', 'biscuits '], ['बिस्कि', 'biscuits '], ['ब्रेड', 'bread'], ['दही', 'curd'], ['नूडल', 'noodles '], ['मैगी', 'noodles'], ['चिप्स', 'chips'], ['भुजिया', 'bhujia'], ['जोड़', 'add'], ['हटा', 'delete']];
const ROMAN = [[/\bdoodh\b/g, 'milk'], [/\b(atta|aata)\b/g, 'flour'], [/\b(cheeni|chini)\b/g, 'sugar'], [/\bnamak\b/g, 'salt'], [/\b(chai|chay)\b/g, 'tea'], [/\btel\b/g, 'oil'], [/\bsabun\b/g, 'soap'], [/\bdahi\b/g, 'curd'], [/\bmaggi\b/g, 'noodles'], [/\bbiscuit\b/g, 'biscuits'], [/\b(udhar|udhaari|credit|owe|owes)\b/g, 'udhaar'], [/\b(munafa|kamai)\b/g, 'profit'], [/\b(hafte|hafta)\b/g, 'week'], [/\b(mahine|mahina)\b/g, 'month'], [/\b(kholo|khol|dikhao|show me|go to)\b/g, 'open'], [/\bbikri\b/g, 'sale']];
const plain = q => { let t = ' ' + q.toLowerCase() + ' '; for (const [a, b] of HI) t = t.replaceAll(a, b); for (const [a, b] of ROMAN) t = t.replace(a, b); return t; };
/* The two ways to call her, as speech-to-text may spell them, only at the start. Gives the words said after it, or null. */
const NAME = '(?:tara|taara|tarah|taraa|tarra|terra|तारा|टारा|तारह)(?=$|[\\s,.!?।])', WAKE = new RegExp(`^[\\s,.]*(?:hello|helo|hallo|हेलो|हैलो|हेल्लो|हेलौ|suno|soono|sunno|सुनो|सुनों)[\\s,.!-]*${NAME}`, 'i');
const wakeRest = t => { const m = t.match(WAKE); return m ? t.slice(m[0].length).replace(/^[\s,.!?।-]+/, '').trim() : null; };
const HELLO = { hello: 'Hello, I am listening', suno: 'Namaste, I am responding' }; // what she says back

/* "Open stock", "bill kholo": moves between screens. Everything else is a question for the assistant. */
function openScreen(q, lang) {
  const t = plain(q).trim().replace(/[?.!।\s]+$/, ''), L = (en, hi) => lang === 'hi' ? hi : en; if (!/^(please )?open\b|\bopen[\u0900-\u097f]*$/.test(t) || t.split(/\s+/).length > 5 || /\bkitn/.test(t)) return null;
  if (/bill|बिल/i.test(q) && /dikh|show|दिखा/i.test(q) && !/\b(new|naya|nayi)\b|नया/i.test(q)) return null; // "show the bills" is a question, not a new bill
  if (/\bbill\b/.test(t)) return { t: L('Opening a new bill.', 'नया बिल खोल रही हूँ।'), run: 'bill' };
  const page = [[/\bscan/, 'scan', 'Scan', 'स्कैन'], [/\bstock/, 'stock', 'Stock', 'स्टॉक'], [/\breport/, 'reports', 'Reports', 'रिपोर्ट'], [/\b(analytics|graph)/, 'analytics', 'Analytics', 'एनालिटिक्स'], [/\bcalendar/, 'sell', 'the sales calendar', 'बिक्री कैलेंडर'], [/\budhaar/, 'more-udhaar', 'Udhaar', 'उधार'], [/\b(setting|theme)/, 'more-look', 'Settings', 'सेटिंग']].find(x => x[0].test(t));
  return page ? { t: L(`Opening ${page[2]}.`, `${page[3]} खोल रही हूँ।`), run: 'go:' + page[1] } : null;
}
/* what she says aloud: "₹5,739" becomes "5739 rupees" */
const spoken = (t, lang) => t.replace(/₹([\d,.]*\d)/g, (_, n) => `${n.replace(/,/g, '')} ${{ hi: 'रुपये', bn: 'টাকা' }[lang] || 'rupees'}`).replace(/\b(\d+) ?g\b/g, '$1 gram').replace(/\b(\d+) ?ml\b/g, '$1 millilitre');

/* ---------- understanding speech, only after you call her or press the mic ---------- */
/* Only the browser's own speech recognition, and only when it promises to work on this device. The sound never goes to a server.
   Without that promise there is no voice input, and typing still works. */
function makeListener(on) { // on: { partial, final, end(reason) }
  const R = window.SpeechRecognition || window.webkitSpeechRecognition, able = !!R && 'processLocally' in R.prototype && typeof R.available === 'function', want = lang => ({ langs: [lang === 'hi' ? 'hi-IN' : 'en-IN'], processLocally: true }); let rec = null, open = false, bad = false;
  const end = why => { if (!open) return; open = false; rec = null; on.end(why); };
  const native = lang => new Promise((ok, no) => {
    const me = rec = new R(); let live = false, err = ''; me.lang = want(lang).langs[0]; me.processLocally = true; me.interimResults = true; me.continuous = false; if (me.processLocally !== true) return no({ code: 'unavailable' });
    me.onstart = () => { live = open = true; ok(); }; me.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? on.final : on.partial)(e.results[i][0].transcript); };
    me.onerror = e => { err = e.error; if (['not-allowed', 'service-not-allowed', 'network', 'language-not-supported', 'audio-capture'].includes(err)) bad = true; };
    me.onend = () => { if (me !== rec) return; live && !bad ? end(err || 'stopped') : (open = false, no({ code: err || 'failed' })); if (live && bad) on.end(err); }; try { me.start(); } catch { bad = true; no({ code: 'failed' }); }
  });
  return {
    can: () => able, hands: () => able && !bad,
    async start(lang) { if (open) return; if (!able) throw { code: 'unavailable' }; const x = await R.available(want(lang)).catch(() => ''); if (x !== 'available') throw { code: x === 'downloadable' || x === 'downloading' ? 'needsFile' : 'unavailable' }; bad = false; return native(lang); },
    fetch: lang => Promise.resolve(R.install?.(want(lang))).then(x => x === true, () => false), // the browser's own speech file, only after a second tap
    stop() { const x = rec; rec = null; open = false; try { x?.abort(); } catch { } }
  };
}

/* ---------- her window ---------- */
function makeTara(app) {
  const box = $('#chat'), btn = $('#tara'), hint = $('#hint'), v = { wake: false, want: false, why: '', mode: 'rest', buf: '', loud: true, lang: 'en', msgs: [], token: 0 };
  try { v.lang = localStorage.getItem('tz-tara-lang') === 'hi' ? 'hi' : 'en'; v.loud = localStorage.getItem('tz-tara-loud') !== '0'; localStorage.removeItem('tz-tara-wake'); localStorage.removeItem('tz-tara-tune'); } catch { }
  const L = (en, hi) => v.lang === 'hi' ? hi : en, keep = (k, x) => { try { localStorage.setItem(k, x); } catch { } };
  const ASKS = () => [['trend', L('How much did I sell today?', 'आज कितनी बिक्री हुई?'), L('Sales', 'बिक्री')], ['alert', L('What is running low?', 'क्या कम है?'), L('Low stock', 'कम स्टॉक')], ['chart', L('What sold most this week?', 'सबसे ज़्यादा क्या बिका?'), L('Best sellers', 'सबसे ज़्यादा बिका')], ['clock', L('What expires soon?', 'क्या एक्सपायर होने वाला है?'), L('Expiry', 'एक्सपायरी')]];
  const words = makeListener({ partial: t => hear(t, false), final: t => hear(t, true), end: why => { if (v.mode !== 'hear') return; if (v.buf.trim()) return settle(100); rest(); if (['network', 'not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(why)) return note(WHY(why)); if (v.follow && Date.now() < v.until && !box.hidden) return listen(true); if (!v.follow) note(L('I did not hear anything. Tap the mic and speak.', 'कुछ सुनाई नहीं दिया। माइक दबाकर बोलिए।')); } });
  const ear = new TaraEar.Ear(); ear.onwake = r => woken(r.phrase);
  ear.onlevel = n => { if (!box.hidden) box.style.setProperty('--lv', Math.min(1, n / 2600).toFixed(2)); }; ear.onrow = r => { if (!box.hidden) box.style.setProperty('--sc', Math.round(r.score * 100) + '%'); };
  ear.onlost = () => { v.wake = false; paint(); note(L('The microphone was unplugged or turned off.', 'माइक बंद हो गया।')); };

  /* drawing */
  const face = c => `<i class="tf ${c || ''}" aria-hidden="true">${taraMark}</i>`;
  function frame() {
    box.innerHTML = `<header>${face()}<div class="tw"><h2>Tara</h2><small id="ts" role="status"></small></div><button class="ib" data-act="tlang" id="tl"></button><button class="ib" data-act="tloud" id="tv"></button><button class="ib" data-act="tnew" aria-label="Start again" title="Start again">${icon('pen')}</button><button class="ib" data-act="tara" aria-label="Close Tara">${icon('x')}</button></header>
    <div class="log" id="log" role="log" tabindex="0" aria-label="Chat with Tara"></div>
    <div class="dock"><p class="tn" id="tn" role="status" hidden></p><form id="tf"><span class="wave" aria-hidden="true">${'<i></i>'.repeat(5)}</span><input id="tq" aria-label="Ask Tara" autocomplete="off" enterkeyhint="send"><button type="button" class="ib mic" id="tm" data-act="tmic"></button><button class="ib send" aria-label="Send">${icon('up')}</button></form>
    <div class="hey"><span>${icon('ear')}</span><p><b>${L('Say “Hello Tara” or “Suno Tara”', '“Suno Tara” या “Hello Tara” बोलिए')}</b><small id="hs"></small></p><button class="sw" role="switch" id="tw" data-act="twake" aria-label="Listen for Hello Tara and Suno Tara"></button><i class="sure" aria-hidden="true"></i></div></div>`;
    $('#tf').onsubmit = e => { e.preventDefault(); const q = $('#tq').value.trim(); if (q) { const by = v.heard; $('#tq').value = ''; paint(); ask(q, by); } }; $('#tq').oninput = () => { if (!$('#tq').value) v.heard = false; paint(); }; log(); paint();
  }
  const lines = l => `<ul class="tl">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const bubble = (m, i) => m.me ? `<p class="u">${esc(m.t)}</p>` : `<div class="a">${face('s')}<div class="ab"${m.lang ? ` lang="${m.lang === 'hg' ? 'hi-Latn' : esc(m.lang)}"` : ''}>${(m.fixed || []).map(([x, y]) => `<small class="tx">${esc(x)} → ${esc(y)}</small>`).join('')}<p>${esc(m.t)}</p>${!m.lines?.length ? '' : m.lines.length > 5 ? `${lines(m.lines.slice(0, 4))}<details><summary>${L(`${m.lines.length - 4} more`, `${m.lines.length - 4} और`)}</summary>${lines(m.lines.slice(4))}</details>` : lines(m.lines)}${m.notes?.length ? `<small class="tx">${esc(m.notes.join(' '))}</small>` : ''}${m.options?.length ? `<div class="ta">${m.options.map((o, j) => `<button data-act="tpick:${i}|${j}">${esc(o.label)}</button>`).join('')}</div>` : ''}<div class="ta">${(m.acts || []).map(([n, a]) => `<button data-act="${esc(a)}">${esc(n)}${icon('arrow')}</button>`).join('')}${mouth(m) ? `<button class="hs" data-act="tsay:${i}" aria-label="Read aloud">${icon('vol')}</button>` : ''}</div></div></div>`;
  function log(add) {
    const l = $('#log'); if (!l) return;
    if (!v.msgs.length) { l.innerHTML = `<div class="hello"><span class="hero">${taraMark}</span><h3>${L('Namaste! What would you like to know?', 'नमस्ते! क्या जानना चाहते हैं?')}</h3><p class="mute">${L('Ask by voice or by typing', 'बोलकर या लिखकर पूछिए')}</p><div class="cards">${ASKS().map(([ic, q, n], j) => `<button data-act="ask:${esc(q)}" style="--j:${j};--t:var(--p${j + 1})"><span class="ic">${icon(ic)}</span><b>${n}</b><small>${q}</small></button>`).join('')}</div></div>`; return; }
    if (!add) l.innerHTML = v.msgs.map(bubble).join(''); else { $('.hello', l)?.remove(); $('.think', l)?.remove(); l.insertAdjacentHTML('beforeend', add); }
    const end = l.lastElementChild; l.scrollTo({ top: end && !end.classList.contains('u') && end.offsetHeight > l.clientHeight ? end.offsetTop : l.scrollHeight, behavior: still() ? 'auto' : 'smooth' });
  }
  function paint() {
    const m = v.mode, open = !box.hidden; btn.dataset.mode = m === 'rest' && v.wake ? 'wake' : m; hint.hidden = open || !(v.wake || v.loading && ear.ctx?.state === 'suspended'); hint.textContent = v.wake ? L('Say “Hello Tara” or “Suno Tara”', '“Suno Tara” या “Hello Tara” बोलिए') : L('Click anywhere to start listening', 'सुनना शुरू करने के लिए कहीं भी क्लिक करें'); ear.muted = m !== 'rest'; box.dataset.wake = v.wake; box.dataset.mode = m; if (!open || !$('#tf')) return;
    $('#ts').textContent = { rest: v.wake ? L('Waiting for my name', 'अपने नाम का इंतज़ार') : L('Ready', 'तैयार'), hear: L('Listening…', 'सुन रही हूँ…'), think: L('Thinking…', 'सोच रही हूँ…'), talk: L('Speaking', 'बोल रही हूँ') }[m]; $('#hs').textContent = v.loading ? L('Getting ready…', 'तैयार हो रहा है…') : v.wake ? L('On. I open for these two only', 'चालू है। मैं सिर्फ़ इन दो पर खुलती हूँ') : v.why === 'blocked' ? L('Allow the microphone for this page', 'इस पेज के लिए माइक चालू करें') : v.why === 'none' ? L('No microphone was found', 'माइक नहीं मिला') : L('Works on this computer, no internet', 'इसी कंप्यूटर पर, बिना इंटरनेट');
    const q = $('#tq'), mic = $('#tm'); q.placeholder = m === 'hear' ? L('Speak now…', 'बोलिए…') : L('Ask a question', 'सवाल पूछिए'); q.readOnly = m === 'hear'; $('#tf').classList.toggle('typed', !!q.value.trim() && m !== 'hear');
    mic.innerHTML = icon(m === 'hear' || m === 'talk' ? 'stop' : 'mic'); mic.setAttribute('aria-label', m === 'hear' ? 'Stop listening' : m === 'talk' ? 'Stop speaking' : 'Ask by voice'); mic.title = mic.getAttribute('aria-label');
    const w = $('#tw'); w.setAttribute('aria-checked', v.want); $('#tv').innerHTML = icon(v.loud ? 'vol' : 'mute'); $('#tv').title = v.loud ? 'Voice replies are on' : 'Voice replies are off'; $('#tv').setAttribute('aria-label', $('#tv').title); $('#tl').innerHTML = `<b>${v.lang === 'hi' ? 'अ' : 'A'}</b>`; $('#tl').title = v.lang === 'hi' ? 'Change to English' : 'हिन्दी में बदलें'; $('#tl').setAttribute('aria-label', $('#tl').title);
  }
  function note(t) { const n = $('#tn'); if (box.hidden || !n) return t && toast(t); n.textContent = t || ''; n.hidden = !t; }
  function open(quiet) {
    const d = $$('dialog[open]:not(.login)').at(-1); (d || document.body).append(box); // stay usable above a bill or the scanner
    if (box.hidden) { box.hidden = false; btn.setAttribute('aria-expanded', true); frame(); if (!quiet && innerWidth > 1000) $('#tq').focus(); }
  }
  function close() { hush(); clearTimeout(v.tq); clearTimeout(v.te); v.token++; v.buf = ''; words.stop(); box.hidden = true; document.body.append(box); btn.setAttribute('aria-expanded', false); v.mode = 'rest'; paint(); }

  /* mouth */
  let voices = []; const load = () => voices = window.speechSynthesis?.getVoices() || []; load(); window.speechSynthesis?.addEventListener?.('voiceschanged', load);
  const pick = lang => { const l = voices.filter(x => x.localService && x.lang.replace('_', '-').toLowerCase().startsWith(lang)), good = l.filter(x => /in$/i.test(x.lang)); return [...good, ...(lang === 'en' ? l : [])].find(x => /female|swara|neerja|heera|kalpana|lekha|veena|google/i.test(x.name)) || good[0] || l[0]; };
  const tongue = t => /[\u0900-\u097f]/.test(t) ? 'hi' : /[\u0980-\u09ff]/.test(t) ? 'bn' : 'en', mouth = m => !!window.speechSynthesis && !!pick(tongue(m.t)); // only voices that are on this device
  function hush() { clearTimeout(v.tt); if (window.speechSynthesis?.speaking || window.speechSynthesis?.pending) speechSynthesis.cancel(); }
  function speak(t, after = () => { }) {
    const me = ++v.token, s = window.speechSynthesis, to = tongue(t), vo = s && pick(to); hush();
    if (!vo || !v.loud) { v.mode = 'rest'; paint(); return after(); }
    const u = new SpeechSynthesisUtterance(spoken(t, to)); u.lang = vo.lang; u.voice = vo; u.rate = 1.02; u.pitch = 1.1; v.mode = 'talk'; paint();
    const done = () => { if (me !== v.token || u._d) return; u._d = 1; clearTimeout(v.tt); setTimeout(() => { if (me !== v.token) return; v.mode = 'rest'; paint(); after(); }, 350); }; // the ear is muted while she talks
    u.onend = u.onerror = done; v.tt = setTimeout(done, 2500 + u.text.length * 110); s.speak(u);
  }

  /* listening to a question */
  const WHY = c => ({ 'not-allowed': L('The microphone is blocked. Allow it for this page, or type your question.', 'माइक बंद है। इस पेज के लिए चालू करें, या लिखकर पूछें।'), not_granted: L('The microphone is blocked. Allow it for this page, or type your question.', 'माइक बंद है। इस पेज के लिए चालू करें, या लिखकर पूछें।'), dismissed: L('Tap the mic again and choose Allow.', 'माइक फिर दबाएँ और Allow चुनें।'), no_gesture: L('Tap the mic and ask your question.', 'माइक दबाकर सवाल पूछिए।'), needsFile: L('Your browser first needs its own speech file for this language. Tap the mic again to let it download that. Your voice stays on this device.', 'इस भाषा के लिए ब्राउज़र को अपनी आवाज़ की फ़ाइल चाहिए। डाउनलोड करने के लिए माइक फिर दबाएँ। आपकी आवाज़ इसी डिवाइस पर रहती है।') }[c] || L('This browser cannot turn speech into words on this device, so the mic stays off. Please type your question.', 'यह ब्राउज़र इसी डिवाइस पर आवाज़ नहीं समझ सकता, इसलिए माइक बंद है। कृपया लिखकर पूछें।'));
  const rest = () => { clearTimeout(v.tq); clearTimeout(v.te); v.buf = ''; v.mode = 'rest'; const q = $('#tq'); if (q?.readOnly) q.value = ''; paint(); };
  function listen(follow) { // follow: she started listening by herself, so stay quiet if nobody speaks
    v.follow = follow; if (!follow) v.until = 0; note(''); const me = v.token; return words.start(v.lang).then(() => { if (me !== v.token || box.hidden) return words.stop(); v.mode = 'hear'; v.buf = ''; $('#tq').value = ''; paint(); clearTimeout(v.te); v.te = setTimeout(() => { if (v.mode === 'hear' && !v.buf) { words.stop(); rest(); if (!follow) note(L('I did not hear anything. Tap the mic and speak.', 'कुछ सुनाई नहीं दिया। माइक दबाकर बोलिए।')); } }, follow ? Math.max(1500, v.until - Date.now()) : 9000); }).catch(e => { rest(); v.file = e?.code === 'needsFile' && !follow; if (!follow) note(WHY(e?.code)); });
  }
  function hear(text, final) {
    if (v.mode !== 'hear' || !text.trim()) return; clearTimeout(v.te); clearTimeout(v.tq);
    const said = `${v.buf} ${text}`.trim().replace(/\s+/g, ' '), q = $('#tq'); if (final) v.buf = said; if (q) { q.value = said; q.scrollLeft = 1e5; } box.classList.add('hot'); clearTimeout(v.th); v.th = setTimeout(() => box.classList.remove('hot'), 350);
    if (final) settle(); else v.tq = setTimeout(() => { v.buf = said; settle(0); }, 3500);
  }
  function settle(ms = 700) { clearTimeout(v.te); clearTimeout(v.tq); v.tq = setTimeout(() => { let t = v.buf.trim(); const w = wakeRest(' ' + t); if (w) t = w; words.stop(); rest(); if (!t) return; if (BYE.test(t)) return bye(t); const q = $('#tq'); if (!q) return; q.value = t; v.heard = true; paint(); note(L('Check the words, then press Send.', 'शब्द देख लीजिए, फिर भेजें दबाइए।')); }, ms); } // words can be misheard, so a person sends them

  const stay = () => { if (box.hidden || !words.hands()) return; v.until = Date.now() + 14000; listen(true); }; // keep the talk going, no need to call her again
  /* "Hello Tara" and "Suno Tara" */
  function woken(phrase) {
    if (document.body.classList.contains('locked') || v.mode !== 'rest') return; v.lang = phrase === 'suno' ? 'hi' : 'en'; keep('tz-tara-lang', v.lang); const had = !box.hidden; open(true); if (had) frame(); btn.classList.add('hop'); setTimeout(() => btn.classList.remove('hop'), 900); v.token++;
    const t = HELLO[phrase] || HELLO.hello; v.msgs.push({ t }); log(bubble(v.msgs.at(-1), v.msgs.length - 1));
    speak(t, () => { if (words.hands()) stay(); else note(L('Tap the mic to ask, or type.', 'पूछने के लिए माइक दबाएँ, या लिखें।')); });
  }
  /* She starts to listen by herself every time the shop opens. The browser asks for the microphone once and remembers the answer. The switch stops her until the shop is opened again. */
  const locked = () => document.body.classList.contains('locked');
  async function wakeOn(byHand) {
    v.want = true; if (v.wake || v.loading) return paint(); v.loading = true; v.why = ''; paint(); if (byHand) note('');
    try {
      await ear.start(); if (!v.want || document.hidden || locked()) ear.stop(); // switched off, logged out or put away while she was getting ready
      else { v.wake = true; if (byHand) note(L('Now say “Hello Tara” or “Suno Tara”. It also works with this window closed.', 'अब “Hello Tara” या “Suno Tara” बोलिए। यह विंडो बंद होने पर भी चलता है।')); }
    } catch (e) {
      if (byHand) await new Promise(r => setTimeout(r, 1200)); v.want = false; v.why = e?.name === 'NotAllowedError' ? 'blocked' : e?.name === 'NotFoundError' ? 'none' : 'failed';
      if (byHand) note(v.why === 'blocked' ? WHY('not-allowed') : v.why === 'none' ? L('No microphone was found on this computer.', 'इस कंप्यूटर पर माइक नहीं मिला।') : L('“Hello Tara” could not start here. Reload the page and try again.', '“Hello Tara” चालू नहीं हुआ। पेज फिर से खोलें।')); console.warn('Hello Tara:', e?.name, e?.message);
    }
    v.loading = false; paint();
  }
  function wakeOff() { v.want = false; if (!v.loading) { v.wake = false; ear.stop(); } paint(); }
  const again = () => { if (locked()) return; if (v.loading) { if (ear.ctx?.state === 'suspended') ear.ctx.resume().catch(() => { }); } else if (v.want && !v.wake) wakeOn(false); }; for (const e of ['pointerup', 'keydown']) addEventListener(e, again); // after a reload some browsers hold sound back until the first tap or key
  navigator.permissions?.query({ name: 'microphone' }).then(p => { p.onchange = () => { if (p.state === 'granted' && v.why === 'blocked' && !locked()) wakeOn(false); }; }).catch(() => { }); // allowed later in the browser's settings
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (v.wake) { ear.stop(); v.wake = false; paint(); } } else if (v.want && !locked()) wakeOn(false); });
  const BYE = /^\W*(bye|goodbye|bye bye|stop|stop listening|that'?s all|ok bye|bas|band karo|chup|alvida)( tara)?\W*$|^\s*(बस|बंद करो|चुप|अलविदा|बाय|ठीक है बस)( तारा)?[\s।.!]*$/i;
  function bye(q) { const m = { me: 1, t: q }, t = L('Okay. Call me when you need me.', 'ठीक है। ज़रूरत हो तो बुला लीजिए।'); v.msgs.push(m, { t }); log(bubble(m) + bubble({ t }, v.msgs.length - 1)); speak(t, close); }
  const ask = (q, aloud) => turn(q, () => Book.ask(q), aloud);
  function turn(said, work, aloud) {
    open(true); note(''); hush(); v.heard = false; const me = ++v.token, m = { me: 1, t: said }; v.msgs.push(m); log(bubble(m)); v.mode = 'think'; paint();
    $('#log').insertAdjacentHTML('beforeend', `<div class="a think">${face('s')}<div class="ab"><span class="dots3"><i></i><i></i><i></i></span></div></div>`); $('#log').scrollTop = 1e6;
    const show = r => { v.msgs.push(r); log(bubble(r, v.msgs.length - 1)); v.mode = 'rest'; paint();
      const leave = r.run && (innerWidth < 1000 || r.run === 'bill' || r.run === 'go:scan'); if (r.run) setTimeout(() => { if (leave) close(); app.run(r.run); }, aloud ? 1500 : 700);
      if (aloud) speak(r.t, () => { if (!leave) stay(); }); };
    const nav = openScreen(said, v.lang); if (nav) return show(nav);
    work().then(a => {
      if (me !== v.token) return; if (a.kind === 'stale') { $('.think', box)?.remove(); return rest(); }
      show({ t: a.text, lang: a.lang, lines: a.lines, notes: a.notes, options: a.options, fixed: a.corrected, acts: a.report ? [[L('See the report', 'रिपोर्ट देखें'), `report:${a.report.kind}|${a.report.which}`]] : a.kind === 'refuse' ? [[L('Add stock', 'माल जोड़ें'), 'addstock'], [L('New bill', 'नया बिल'), 'bill']] : [] });
    }, () => { if (me === v.token) show({ t: L('I could not open the shop book just now. Please ask again.', 'अभी दुकान की किताब नहीं खुल पाई। फिर से पूछिए।') }); });
  }
  const fresh = () => { hush(); v.token++; v.msgs = []; v.heard = false; words.stop(); rest(); note(''); log(); return Book.forget(); };
  addEventListener('pagehide', hush);
  return {
    v, ear, close, ask: q => ask(q), toggle: () => box.hidden ? open() : close(), off: () => { wakeOff(); close(); }, woken,
    mic: () => { if (v.mode === 'talk') { hush(); v.token++; return rest(); } if (v.mode === 'hear') { if (v.buf.trim() || $('#tq').value.trim()) { v.buf ||= $('#tq').value; return settle(0); } words.stop(); return rest(); } hush(); v.token++; if (!words.can()) return note(WHY('')); if (v.file) { v.file = false; note(L('Downloading the speech file…', 'आवाज़ की फ़ाइल डाउनलोड हो रही है…')); return words.fetch(v.lang).then(ok => note(ok ? L('Ready. Tap the mic and speak.', 'तैयार। माइक दबाकर बोलिए।') : WHY(''))); } listen(false); },
    wake: () => v.want ? wakeOff() : wakeOn(true), auto: () => { wakeOn(false); },
    lang: () => { v.lang = v.lang === 'hi' ? 'en' : 'hi'; keep('tz-tara-lang', v.lang); hush(); words.stop(); v.token++; rest(); frame(); },
    loud: () => { v.loud = !v.loud; keep('tz-tara-loud', v.loud ? 1 : 0); if (!v.loud) { hush(); if (v.mode === 'talk') { v.token++; v.mode = 'rest'; } } paint(); },
    fresh, clear: fresh, pick: a => { const [i, j] = a.split('|'), o = v.msgs[i]?.options?.[j]; if (o) turn(o.label, () => Book.choose(o)); }, say: i => { const l = v.loud; v.loud = true; speak(v.msgs[i].t); v.loud = l; }
  };
}
if (typeof module !== 'undefined') module.exports = { openScreen, wakeRest, spoken, HELLO };
