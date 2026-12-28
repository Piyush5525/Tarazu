/* The way in: log in, a login code, or a new account in three steps.
   Preview only: nothing typed here is checked, sent or saved. The real check belongs to the backend (see onEnter). */
function openLogin({ mode = 'in', name = '', onEnter }) {
  const FLAGS = [['IN', '+91', 10, '98765 43210'], ['NP', '+977', 10, '98412 34567'], ['BD', '+880', 10, '17123 45678'], ['AE', '+971', 9, '50 123 4567'], ['GB', '+44', 10, '7400 123456'], ['US', '+1', 10, '201 555 0123']];
  const G = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M21.600 12.200c0-.7-.1-1.400-.2-2H12v3.900h5.400a4.600 4.600 0 0 1-2 3v2.500h3.200c1.900-1.700 3-4.300 3-7.400zM12 22c2.700 0 5-.9 6.600-2.400l-3.200-2.500c-.9.6-2 1-3.400 1-2.600 0-4.800-1.800-5.600-4.100H3.100v2.600A10 10 0 0 0 12 22zM6.400 14a6 6 0 0 1 0-3.900V7.400H3.100a10 10 0 0 0 0 9.200zM12 6c1.500 0 2.800.5 3.800 1.500l2.900-2.900A10 10 0 0 0 3.100 7.400L6.400 10c.8-2.300 3-4 5.600-4z"/></svg>';
  const logo = '<span class="logo"><i class="stand"></i><i class="beam"><i class="bar"></i><i class="pan l"></i><i class="pan r"></i></i></span>';
  const S = { mode, step: 1, who: '', id: '', pass: false, busy: false }, field = (id, label, html, x = '') => `<div class="lf ${x}" id="f-${id}"><label for="l-${id}">${label}</label><div class="gl" data-g="field">${html}</div><p class="le" id="e-${id}" role="alert"></p></div>`;
  const inp = (id, x = '') => `<input id="l-${id}" name="tz-${id}" spellcheck="false" autocapitalize="none" ${x}>`, pass = auto => `${inp('pass', `type="password" placeholder="••••••••••••" autocomplete="${auto}" maxlength="64"`)}<button type="button" class="eye" data-l="eye" aria-label="Show password" aria-pressed="false"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS.eye}</svg></button>`;
  const law = t => `<p class="law">By ${t} I confirm that I have read and agree to the Tarazu<br><button type="button" class="lk" data-l="law">Privacy Policy and Terms of Service</button>.</p><p class="law pv">Preview only: use a made-up password. It is never saved.</p>`;
  const google = t => `<div class="or"><span>Or</span></div><button type="button" class="gl goog" data-g="field" data-l="google">${G}${t} with Google</button>`;
  const FORM = {
    in: () => `<h2>Welcome back</h2>${field('id', 'Email or username', inp('id', 'placeholder="ramesh@example.com" autocomplete="off"'))}${field('pass', 'Password', pass('off'))}<div class="lr"><button type="button" class="ck" role="checkbox" aria-checked="true" data-l="ck"><span>${icon('check')}</span>Remember me</button><button type="button" class="lk" data-l="go:code">Forgot password?</button></div><button class="lb"><span>Log in</span></button><p class="alt">New to Tarazu? <button type="button" class="lk" data-l="go:up">Create an account</button></p>${google('Log in')}${law('logging in')}`,
    up: () => `<h2>Join us</h2>${field('tel', 'Phone number', `<span class="cc"><select id="l-cc" aria-label="Country code">${FLAGS.map(f => `<option value="${f[0]}">${f[0]} ${f[1]}</option>`).join('')}</select><b id="cct"><small>IN</small> +91</b>${icon('down')}</span>${inp('tel', 'type="tel" inputmode="tel" placeholder="98765 43210" autocomplete="off"')}`)}<div class="l2">${field('name', 'Full name', inp('name', 'placeholder="Ramesh Kumar" autocomplete="off" maxlength="60"').replace('autocapitalize="none"', 'autocapitalize="words"'))}${field('user', 'Username', inp('user', 'placeholder="rameshstore" autocomplete="off" maxlength="24"') + `<span class="okk">${icon('check')}</span>`)}</div>${field('pass', 'Password', pass('new-password'))}<p class="rules"><span id="r1">At least 12 characters, no more than 20.</span><br><span id="r2">Uppercase and lowercase letters,</span> <span id="r3">numbers or symbols.</span></p><button class="lb"><span>Continue</span></button><p class="alt">Already have an account? <button type="button" class="lk" data-l="go:in">Log in</button></p>${google('Sign up')}${law('signing up')}`,
    code: () => `<h2>Enter your code</h2><p class="alt wide">Open Tarazu on the owner's phone. It shows a login code with 6 digits.</p>${field('code', 'Login code', `<span class="six">${'<i></i>'.repeat(6)}</span>${inp('code', 'inputmode="numeric" maxlength="6" autocomplete="off"')}`, 'big6')}<button class="lb"><span>Check code</span></button><p class="alt">Remember it now? <button type="button" class="lk" data-l="go:in">Log in</button></p><p class="law pv">Preview code: 123456</p>`,
    done: () => `<h2>Welcome${S.who ? ', ' + esc(S.who) : ''}</h2><div class="drop1" data-g="drop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 12.500l4.200 4.200 8.800-9.200"/></svg></div><p class="alt wide">${S.made ? `Your account @${esc(S.id)} is ready. Next, set up your shop.` : 'Your shop book is open and ready.'}</p><button class="lb"><span>${S.made ? 'Continue to your shop' : 'Open my shop'}</span></button>`,
    shop: () => `<h2>Set up your shop</h2><p class="alt wide">This name shows at the top and on every bill.</p>${field('shop', 'Shop name', inp('shop', 'placeholder="Kumar General Store" autocomplete="off" maxlength="40"').replace('autocapitalize="none"', 'autocapitalize="words"'))}<button class="lb"><span>Continue</span></button>`,
    stock: () => `<h2>Add your stock</h2><p class="alt wide">Fill it from Excel now, or start selling and add it later.</p><button class="lb" data-end="import"><span>Import from Excel</span></button><button type="button" class="gl goog" data-g="field" data-l="later">Do this later</button>`
  };
  const isUp = () => ['up', 'shop', 'stock'].includes(S.mode) || S.mode === 'done' && S.made;
  const SIDE = () => isUp() ? { chip: 'Join us to sell smarter ✨', h: 'Start your shop book', p: 'Three simple steps and your shop is ready to run.', t: [['1', 'Create your account'], ['2', 'Set up your shop'], ['3', 'Add your stock']] } : { chip: 'Good to see you again 👋', h: 'Pick up where you left off', p: 'Your sales, stock and udhaar are waiting for you.', t: [['Offline', 'works without internet'], ['Multiple phones', 'share one shop book'], ['Excel', 'fills your stock quickly']] };

  const d = dialog(`<canvas class="lcv" aria-hidden="true"></canvas><div class="lw"><div class="lcard"><div class="lpane"></div><section class="ls" id="ls"></section><form class="lform" id="lform" novalidate></form></div></div>`, { cls: 'login', label: 'Log in to Tarazu' });
  d.addEventListener('cancel', e => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  const q = s => $(s, d), card = q('.lcard'), pane = q('.lpane'), form = q('#lform'), side = q('#ls'), gl = new Glass(q('.lcv')); let on = false, gone = false, raf = 0, hold = 0;
  form.setAttribute('autocomplete', 'off');

  /* springs: every moving number eases like jelly */
  const spring = (v, k = 170, c = 17) => ({ v, to: v, s: 0, k, c, step(t) { const a = (this.to - this.v) * this.k - this.s * this.c; this.s += a * t; this.v += this.s * t; return Math.abs(this.to - this.v) > .0008 || Math.abs(this.s) > .004; }, set(x) { this.v = this.to = x; this.s = 0; } });
  const M = { fade: spring(0, 40, 13), grow: spring(0, 62, 11.500), wob: spring(0, 60, 9), l: spring(0, 150, 21), r: spring(.5, 150, 21), pane: spring(0, 60, 16), drop: spring(0, 120, 11) }, el = new WeakMap(); let last = 0, T = 0;
  const flat = () => still() || !on;
  function shapes() {
    const c = card.getBoundingClientRect(), g = Math.max(0, M.grow.v), cx = innerWidth / 2, cy = c.top + Math.min(c.height, innerHeight - c.top * 1) / 2, small = c.width < 720, w = c.width * g, h = c.height * (g < 1 ? g ** 1.12 : g), x = c.left + c.width / 2 + (cx - c.left - c.width / 2) * (1 - g) - w / 2, y = (c.top + c.height / 2) * g + (innerHeight / 2) * (1 - g) - h / 2, wob = Math.abs(M.wob.v), out = [];
    out.push({ x, y, w, h, r: Math.max(36, (1 - Math.min(1, g)) * 200), a: Math.min(1, g * 12), kind: 0, edge: 24, wob: wob * 9, t: T, shadow: .34, blur: 1 });
    const pr = (small ? side : pane).getBoundingClientRect(), a = M.pane.v; if (a > .01) { const X = small ? pr.left : c.left + 12 + (c.width - 24) * M.l.v, X2 = small ? pr.right : c.left + 12 + (c.width - 24) * M.r.v; out.push({ x: X, y: pr.top, w: X2 - X, h: pr.height, r: 28, a, kind: 1, edge: 18, wob: wob * 6, t: T + .7, blur: .42 }); }
    for (const e of $$('[data-g]', d)) { const r = e.getBoundingClientRect(), s = el.get(e) || (el.set(e, { a: 0, born: T, wob: 1 }), el.get(e)); s.want = form.style.visibility === 'hidden' && form.contains(e) ? 0 : +getComputedStyle(e.closest('.fx') || e).opacity; s.a = s.want; s.wob *= .93; if (r.bottom < 0 || r.top > innerHeight) continue; const k = e.dataset.g; if (k === 'drop') { const z = Math.max(0, M.drop.v), m = r.width * z; out.push({ x: r.left + (r.width - m) / 2, y: r.top + (r.height - m) / 2, w: m, h: m, r: m / 2, a: Math.min(1, z * 4), kind: 5, edge: Math.max(4, 15 * z), wob: Math.abs(M.drop.s) * 1.3, t: T, shadow: .12, blur: .3 }); continue; }
      out.push({ x: r.left - 1, y: r.top - 1, w: r.width + 2, h: r.height + 2, r: k === 'tile' ? 20 : 17, a: s.a, kind: k === 'tile' ? (e.classList.contains('now') ? 4 : 3) : 2, edge: k === 'tile' ? 15 : 11, wob: s.wob * 3.5, t: T + r.left / 90, blur: k === 'tile' ? .5 : 1 }); }
    return out;
  }
  function frame(t) {
    raf = 0; if (gone) return; const dt = Math.min(.032, (t - last) / 1000 || .016); last = t; T += dt; let busy = t < hold; for (let i = 0; i < 2; i++) for (const k in M) busy = M[k].step(dt / 2) || busy; gl.fade = Math.min(1, Math.max(0, M.fade.v)); gl.draw(shapes()); if (busy) tick();
  }
  const tick = () => { if (on && !raf && !gone) raf = requestAnimationFrame(frame); }, run = ms => { hold = Math.max(hold, performance.now() + ms); if (!raf) last = performance.now(); tick(); };
  const shakeGlass = (e, n = 1) => { const s = el.get(e); if (s) s.wob = n; run(700); };

  /* content: words and fields come out of a blur, one after another */
  const pop = (box, wait = 0, gap = 45) => { [...box.children].forEach((x, i) => { x.classList.add('fx'); if (still()) return; const a = x.animate([{ opacity: 0, filter: 'blur(14px)', translate: '0 12px' }, { opacity: 1, filter: 'blur(0)', translate: '0 0' }], { duration: 620, delay: wait + i * gap, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }); a.onfinish = () => run(60); }); run(wait + box.children.length * gap + 800); };
  const hide = box => still() || !box.children.length ? Promise.resolve() : (run(320), Promise.all([...box.children].map((x, i) => x.animate([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(12px)' }], { duration: 190, delay: i * 9, fill: 'forwards' }).finished.catch(() => { }))));
  function drawSide() { const s = SIDE(), n = S.mode === 'shop' || S.mode === 'done' && S.made ? 2 : S.mode === 'stock' ? 3 : 1; side.innerHTML = `<div class="lbr">${logo}<b>Tarazu</b></div><span class="chip2">${s.chip}</span><h1>${s.h}</h1><p>${s.p}</p><div class="tiles">${s.t.map(([a, b], i) => isUp() ? `<div class="tile st ${i + 1 === n ? 'now' : ''} ${i + 1 < n ? 'ok' : ''}" data-g="tile" ${i + 1 === n ? 'aria-current="step"' : ''}><b>${i + 1 < n ? icon('check') : a}</b><span>${b}</span></div>` : `<div class="tile" data-g="tile"><b>${a}</b><span>${b}</span></div>`).join('')}</div>`; }
  function steps() { const n = S.mode === 'stock' ? 3 : 2; $$('.tile', side).forEach((t, i) => { const was = t.classList.contains('now'); t.classList.toggle('now', i + 1 === n); t.classList.toggle('ok', i + 1 < n); i + 1 === n ? t.setAttribute('aria-current', 'step') : t.removeAttribute('aria-current'); $('b', t).innerHTML = i + 1 < n ? icon('check') : i + 1; if (was !== (i + 1 === n)) { if (!still()) t.animate([{ opacity: .2, filter: 'blur(8px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 500 }); shakeGlass(t); } }); }
  function drawForm() { form.className = `lform m-${S.mode}`; form.innerHTML = FORM[S.mode](); card.dataset.side = isUp() ? 'right' : 'left'; card.dataset.mode = S.mode; card.scrollTop = 0; S.pass = false; }
  const focus = () => { if (innerWidth > 900) $('input', form)?.focus({ preventScroll: true }); else $('h2', form)?.scrollIntoView({ block: 'nearest' }); };

  async function show(m) {
    if (S.busy) return; S.busy = true; const was = isUp(), from = S.mode; S.mode = m; const now = isUp(), swap = was !== now;
    if (swap) { // the dark glass stretches over the whole card, then lets go of the other side
      await Promise.all([hide(form), hide(side)]); if (gone) return; const right = now; if (flat()) { M.l.set(right ? .5 : 0); M.r.set(right ? 1 : .5); } else { M.wob.v = .75; M.wob.to = 0; (right ? M.r : M.l).to = right ? 1 : 0; setTimeout(() => { (right ? M.l : M.r).to = .5; run(1200); }, 260); run(1500); }
      drawForm(); side.innerHTML = ''; pop(form, 170); setTimeout(() => { if (gone) return; drawSide(); pop(side, 0, 60); }, still() ? 0 : 520);
    } else { await hide(form); if (gone) return; M.wob.v = .45; drawForm(); pop(form, 40); if (now) steps(); }
    if (m === 'done') { M.drop.set(0); setTimeout(() => { if (gone) return; still() ? M.drop.set(1) : M.drop.to = 1; q('.drop1')?.classList.add('go'); run(1600); }, still() ? 0 : 260); }
    S.busy = false; setTimeout(focus, still() ? 0 : 520); if (from !== m) d.setAttribute('aria-label', { in: 'Log in to Tarazu', up: 'Create an account', code: 'Enter your code', done: 'Welcome', shop: 'Set up your shop', stock: 'Add your stock' }[m]);
  }

  /* checks */
  const val = id => (q('#l-' + id)?.value || '').trim(), bad = (id, t) => { const f = q('#f-' + id); if (!f) return !!t; const had = f.classList.contains('no'); f.classList.toggle('no', !!t); q('#e-' + id).textContent = t || ''; const i = q('#l-' + id); i.setAttribute('aria-invalid', !!t); i.setAttribute('aria-describedby', 'e-' + id); if (t && !had) shakeGlass($('.gl', f), 1.6); else run(200); return !!t; };
  const rules = p => [p.length >= 12 && p.length <= 20, /[a-z]/.test(p) && /[A-Z]/.test(p), /[^a-zA-Z\s]/.test(p)], cc = () => FLAGS.find(f => f[0] === (q('#l-cc')?.value || 'IN')), tel = () => { const f = cc(); let n = val('tel').replace(/\D/g, ''); if (val('tel').startsWith('+') && n.startsWith(f[1].slice(1))) n = n.slice(f[1].length - 1); return n.length > f[2] ? n.replace(/^0+/, '') : n; };
  const CHECK = {
    id: () => { const v = val('id'); return !v ? 'Enter your email or username.' : v.includes('@') && !/^\S+@\S+\.\S{2,}$/.test(v) ? 'This email is not complete.' : v.length < 3 ? 'This is too short.' : ''; },
    tel: () => { const n = tel(), f = cc(); return !n ? 'Enter your phone number.' : n.length !== f[2] || f[0] === 'IN' && !/^[6-9]/.test(n) ? `Enter a ${f[2]}-digit number.` : ''; }, name: () => val('name').length < 2 ? 'Tell us your name.' : '', user: () => /^[a-z0-9_.]{3,20}$/i.test(val('user')) ? '' : 'Use 3–20 letters, numbers, _ or .',
    pass: () => { const p = q('#l-pass')?.value || ''; return S.mode === 'in' ? (p ? '' : 'Enter your password.') : rules(p).every(Boolean) ? '' : 'Follow the rules below.'; }, code: () => /^\d{6}$/.test(val('code')) ? (val('code') === '123456' ? '' : 'This code is not right. Try again.') : 'Enter all 6 digits.', shop: () => val('shop').length < 2 ? 'Write your shop name.' : ''
  };
  form.addEventListener('input', e => {
    const id = e.target.id.slice(2); if (id === 'pass' && S.mode === 'up') { const r = rules(e.target.value); ['r1', 'r2', 'r3'].forEach((x, i) => q('#' + x).classList.toggle('y', r[i])); } if (id === 'user') q('#f-user').classList.toggle('yes', !CHECK.user()); if (id === 'code') { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); $$('.six i', form).forEach((b, i) => { const n = e.target.value[i] || ''; if (b.textContent !== n) { b.textContent = n; if (n && !still()) b.animate([{ scale: .4, filter: 'blur(5px)' }, { scale: 1, filter: 'blur(0)' }], { duration: 260 }); } }); }
    if (q('#f-' + id)?.classList.contains('no') && !CHECK[id]()) bad(id, '');
  });
  form.addEventListener('change', e => { if (e.target.id === 'l-cc') { const f = cc(); q('#cct').innerHTML = `<small>${f[0]}</small> ${f[1]}`; q('#l-tel').placeholder = f[3]; if (q('#f-tel').classList.contains('no')) bad('tel', CHECK.tel()); } });
  form.addEventListener('focusin', e => { const g = e.target.closest('.gl'); if (g) shakeGlass(g, .7); });
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (S.busy) return; const b = $('.lb', form), ids = { in: ['id', 'pass'], up: ['tel', 'name', 'user', 'pass'], code: ['code'], shop: ['shop'] }[S.mode] || [], wrong = ids.filter(i => bad(i, CHECK[i]())); if (wrong.length) { q('#l-' + wrong[0]).focus(); return; }
    if (S.mode === 'done') return S.made ? show('shop') : leave(); if (S.mode === 'stock') return leave('import');
    if (S.mode === 'in') { S.id = val('id'); S.who = S.shop || name; S.keep = q('.ck').getAttribute('aria-checked') === 'true'; } if (S.mode === 'up') { S.id = val('user'); S.who = val('name').split(/\s+/)[0]; S.full = val('name'); S.made = true; S.keep = true; } if (S.mode === 'code') { S.who = name; S.keep = true; } if (S.mode === 'shop') S.shop = val('shop');
    if (q('#l-pass')) q('#l-pass').value = ''; // never kept
    S.busy = true; b.disabled = true; b.classList.add('wait'); b.innerHTML = '<span class="spin"></span><span role="status">Please wait</span>'; await new Promise(r => setTimeout(r, still() ? 50 : S.mode === 'shop' ? 500 : 1300)); S.busy = false; if (gone) return; show(S.mode === 'shop' ? 'stock' : 'done');
  });
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-l]'); if (!b || S.busy) return; const [a, v] = b.dataset.l.split(':');
    if (a === 'go') show(v); if (a === 'ck') { b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); } if (a === 'later') leave(); if (a === 'law') toast('Your policy page will open here'); if (a === 'google') toast('Google login starts working when the backend is connected');
    if (a === 'eye') { S.pass = !S.pass; const i = q('#l-pass'); i.type = S.pass ? 'text' : 'password'; b.setAttribute('aria-pressed', S.pass); b.setAttribute('aria-label', S.pass ? 'Hide password' : 'Show password'); $('svg', b).innerHTML = ICONS[S.pass ? 'eyeoff' : 'eye']; if (!still()) b.animate([{ scale: .6 }, { scale: 1 }], { duration: 260, easing: 'cubic-bezier(.3,1.5,.5,1)' }); i.focus(); }
  });
  d.addEventListener('scroll', () => run(80), { passive: true }); const rs = () => run(200); addEventListener('resize', rs);
  function leave(then) { // the card turns back into a drop and the shop appears
    if (gone || S.leaving) return; S.leaving = true; onEnter({ id: S.id, full: S.full, shop: S.shop, keep: S.keep }); if (flat()) return end(then); hide(form); hide(side); M.pane.to = 0; M.wob.v = .8; setTimeout(() => { M.grow.k = 90; M.grow.c = 19; M.grow.to = 0; run(900); }, 170); setTimeout(() => d.classList.add('out'), 420); setTimeout(() => end(then), 820);
  }
  const end = then => { gone = true; removeEventListener('resize', rs); gl.free(); d.done(); if (then) setTimeout(() => A_run(then), 700); }; const A_run = a => d.after?.(a); d.after = openLogin.run;

  /* opening */
  drawForm(); const right = isUp(); M.l.set(right ? .5 : 0); M.r.set(right ? 1 : .5); d.classList.add('dark0');
  gl.ready.then(() => {
    if (gone) return; on = true; d.classList.remove('dark0'); if (still()) { M.fade.set(1); M.grow.set(1); M.pane.set(1); drawSide(); run(60); return focus(); }
    form.style.visibility = 'hidden'; M.fade.to = 1; run(3200); setTimeout(() => { M.grow.to = 1; M.wob.v = 1.5; run(2500); }, 520); setTimeout(() => { M.pane.to = 1; drawSide(); pop(side, 0, 70); form.style.visibility = ''; pop(form, 160, 50); run(1800); }, 1150); setTimeout(focus, 2300);
  }).catch(() => { d.classList.remove('dark0'); d.classList.add('plain'); try { d.style.background = `url(${Glass.scene().toDataURL('image/jpeg', .9)}) center/cover`; } catch { } drawSide(); pop(side); pop(form, 120); }); // no WebGL: ordinary frosted glass
  return d;
}
