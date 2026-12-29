/* The upload pill. A sheet floats above it, is dropped in, travels through while the pill bulges round it, then the pill turns green.
   const up = makeUpload(box, { sample }); await up.play(name, job, from)   job: the promise that really reads the file.
   Every frame is worked out from the time since the drop, so it can be tested at any moment. */
function makeUpload(box, { sample }) {
  const W = 433, H = 120, CX = 350, TOP = 178, CY = TOP + H / 2, REST = { x: 326, y: 84 }, SLOT = 53, HILL = 21;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), at = (t, a, b) => clamp((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, out = k => 1 - (1 - k) ** 3, io = k => k * k * (3 - 2 * k), back = k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
  box.innerHTML = `<svg class="upsvg" viewBox="0 0 700 340" role="group" aria-label="Upload an Excel sheet"><defs><clipPath id="uin"><path/></clipPath><linearGradient id="uwg"><stop offset="0" class="e0"/><stop offset=".5" class="e1"/><stop offset="1" class="e2"/></linearGradient></defs>
    <g class="upill" role="button" tabindex="0" aria-label="Choose an Excel file" data-act="choose"><path class="o"/><path class="n"/><path class="s"/><path class="r"/><g class="under"></g><g clip-path="url(#uin)"><rect class="w1" y="90" height="250" width="44" fill="url(#uwg)"/><rect class="w2" y="90" height="250"/></g>
    <text class="t a">Drop file to upload</text><text class="t b">Release to upload</text><text class="t c"></text><g class="cl"><path class="cloud" pathLength="1" d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path class="arrow" pathLength="1" d="M12 21v-9"/><path class="arrow" pathLength="1" d="m8 16 4-4 4 4"/></g><path class="ck" pathLength="1" d="M-16 1 -5 12 17 -12"/><g class="dn">${[...'Uploaded'].map(c => `<tspan>${c}</tspan>`).join('')}</g></g>
    <text class="pc"></text><g class="over"><g class="sheet"><path class="pg" d="M-36-57H22L43-36V50a7 7 0 0 1-7 7H-36a7 7 0 0 1-7-7V-50a7 7 0 0 1 7-7Z"/><path class="fo" d="M22-57V-43a7 7 0 0 0 7 7H43Z"/><path class="ln" d="M-26-33H16M-26-21H26M-26-9H6"/><rect class="bd" x="-27" y="23" width="42" height="22" rx="5"/><text class="ext" x="-6" y="38.5">XLSX</text></g></g><g class="bub">${[5.5, 4, 3.2].map(r => `<circle r="${r}"/>`).join('')}</g></svg><p class="sr" role="status"></p>`;
  const q = s => box.querySelector(s), svg = q('svg'), pill = q('.upill'), P = Object.fromEntries(['o', 'n', 's', 'r', 'w1', 'w2', 'cl', 'cloud', 'ck', 'pc', 'sheet', 'under', 'over', 'ext'].map(k => [k, q('.' + k)])), clip = q('#uin path'), arrows = [...box.querySelectorAll('.arrow')], ta = q('.t.a'), tb = q('.t.b'), tc = q('.t.c'), dots = [...box.querySelectorAll('.bub circle')], live = q('.sr');
  const dn = q('.dn'); dn.innerHTML = ''; const word = document.createElementNS(svg.namespaceURI, 'text'); word.setAttribute('class', 't d'); word.innerHTML = [...'Uploaded'].map(c => `<tspan>${c}</tspan>`).join(''); dn.append(word); const letters = [...word.children];
  const fitBox = () => svg.setAttribute('viewBox', box.clientWidth < 560 ? '105 0 490 340' : '0 0 700 340'), ro = new ResizeObserver(fitBox); ro.observe(box); fitBox();
  const set = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); }, op = (e, v) => e.style.opacity = v;
  /* outline of the pill, `inset` inside its edge, with a hill of height up/down around x = fx */
  function shape(w, inset, fx, up, down) {
    const r0 = H / 2 - inset, hw = w / 2 - inset, near = s => Math.max(up, down) / HILL * clamp(1 - (w / 2 - s * (fx - CX) - SLOT) / 45), L = near(-1), R = near(1), l = CX - hw - 9 * L, r = CX + hw + 9 * R, hill = x => 1 - io(clamp((Math.abs(x - fx) - 30) / 80)), top = [], bot = [], N = 72;
    for (let i = 0; i <= N; i++) {
      const x = mix(l, r, (1 - Math.cos(Math.PI * i / N)) / 2), a = clamp((l + r0 - x) / r0), b = clamp((x - r + r0) / r0), e = a > 0 ? 2 + 1.5 * L : 2 + 1.5 * R, cap = (1 - Math.max(a, b) ** e) ** (1 / e), h = hill(x);
      top.push(`${x.toFixed(1)} ${(CY - (r0 + up * h) * cap).toFixed(1)}`); bot.push(`${x.toFixed(1)} ${(CY + (r0 + down * h) * cap).toFixed(1)}`);
    }
    return `M${top.join('L')}L${bot.reverse().join('L')}Z`;
  }
  const f = { x: REST.x, y: REST.y, r: -5, k: 1 }; let hot = 0, bump = 0, drag = null, play = null, T0 = performance.now(), seen = T0;
  const inside = (x, y) => Math.abs(x - CX) < W / 2 + 20 && y > TOP - 78 && y < TOP + H + 50;
  function draw({ w = W, fx = f.x, up = 0, down = 0, tint = 0, ring = 0, strip = 1, wipe = 0 }) {
    P.o.setAttribute('d', shape(w, 0, fx, up, down)); const n = shape(w, 10, fx, up, down); P.n.setAttribute('d', n); clip.setAttribute('d', n); P.r.setAttribute('d', ring > .01 ? shape(w, 5, fx, up, down) : ''); op(P.r, ring); P.n.style.setProperty('--tint', `${tint * 100}%`); svg.style.setProperty('--tint', `${tint * 100}%`);
    const l = CX - W / 2 + 105, m = l + 4.5, g = 4.5 * strip, u = TOP + 10 - up * (1 - io(clamp((Math.abs(m - fx) - 30) / 80))) - 1, d = TOP + H - 9, c = 10 * strip; op(P.s, strip > .02 ? 1 : 0); P.s.setAttribute('d', `M${m - g - c} ${u}Q${m - g} ${u} ${m - g} ${u + c}V${d - c}Q${m - g} ${d} ${m - g - c} ${d}H${m + g + c}Q${m + g} ${d} ${m + g} ${d - c}V${u + c}Q${m + g} ${u} ${m + g + c} ${u}Z`);
    const x = mix(CX + W / 2 + 14, CX - W / 2 - 46, wipe); set(P.w1, { x }); set(P.w2, { x: x + 43, width: 700 }); op(P.w1, wipe ? 1 : 0); op(P.w2, wipe ? 1 : 0);
  }
  const sheet = (o = 1) => { P.sheet.setAttribute('transform', `translate(${f.x} ${f.y}) rotate(${f.r}) scale(${f.k})`); op(P.sheet, o); };
  const cloud = (x, k, o, white) => { P.cl.setAttribute('transform', `translate(${x} ${CY}) scale(${k}) translate(-12 -12.5)`); op(P.cl, o); P.cl.style.stroke = white ? '#fff' : ''; };
  const blurIn = (e, k, dy = 0) => { op(e, k); e.style.filter = k > 0 && k < 1 ? `blur(${(1 - k) * 5}px)` : ''; e.setAttribute('transform', `translate(0 ${dy * (1 - k)})`); };
  const CLX = CX - W / 2 + 56, TX = CX - W / 2 + 142; [ta, tb, tc].forEach(e => set(e, { x: TX, y: CY + 10 }));
  const PACE = [[.72, 0], [.85, 5], [.92, 10], [1.1, 14], [1.25, 19], [1.4, 26], [1.65, 36], [1.85, 46], [1.98, 53], [2.18, 55], [2.25, 59], [2.45, 68], [2.58, 73], [2.7, 88], [2.85, 97], [2.98, 99], [3.05, 100]];
  const pace = t => { if (t <= PACE[0][0]) return 0; for (let i = 1; i < PACE.length; i++) if (t < PACE[i][0]) { const [a, p] = PACE[i - 1], [b, r] = PACE[i]; return mix(p, r, (t - a) / (b - a)); } return 100; };
  function idle(now, dt) {
    const s = (now - T0) / 1000, to = drag || { x: REST.x + Math.sin(s * .9) * 3, y: REST.y + Math.sin(s * 1.7) * 4 }, over = drag && inside(drag.x, drag.y), k = 1 - Math.exp(-dt * (drag ? 22 : 9)), px = f.x; f.x = mix(f.x, to.x, k); f.y = mix(f.y, to.y, k);
    f.r = mix(f.r, drag ? clamp((f.x - px) * 1.2, -12, 12) + (over ? 1 : -3) : -5 + Math.sin(s * 1.3) * 1.6, 1 - Math.exp(-dt * 10)); f.k = mix(f.k, over ? .88 : 1, 1 - Math.exp(-dt * 12)); hot = mix(hot, over ? 1 : 0, 1 - Math.exp(-dt * 13)); if (hot < .004) hot = 0;
    const edge = over ? 13 * clamp(1 - Math.abs(f.y + 40 - TOP) / 60) : 0; bump = mix(bump, edge, 1 - Math.exp(-dt * 14)); draw({ up: bump, tint: hot, ring: hot }); blurIn(ta, clamp(1 - hot * 2)); blurIn(tb, clamp(hot * 2 - 1)); cloud(CLX, 1.08, 1 - hot * .5); sheet();
  }
  function run(p, now) {
    let t = (now - p.t0) / 1000 - p.held; if (!p.ready && t > 2.7) { p.held += t - 2.7; t = 2.7; } // the file is still being read: wait near the end
    if (p.bad) { const k = at(t, p.bad, p.bad + .5), b = p.badAt; f.x = mix(b.x, REST.x, out(k)); f.y = mix(b.y, REST.y, out(k)); f.r = -5 * k; f.k = mix(.95, 1, k); sheet(mix(.5, 1, k)); draw({ up: HILL * (1 - back(k)), down: HILL * (1 - back(k)), strip: k }); op(tc, 1 - k); op(ta, k); op(P.pc, 0); cloud(CLX, 1.08, 1); if (k >= 1) { P.over.append(P.sheet); P.ext.textContent = 'XLSX'; play = null; T0 = now; p.no(p.why); } return; }
    const pc = pace(t), go = out(at(t, 0, .3)), px = mix(CX - W / 2 + SLOT, CX + W / 2 - SLOT, pc / 100), gone = at(t, 3.22, 3.42), hill = HILL * (1 - (gone ? back(gone) : 0)), s = p.from;
    if (t < 3.7) { f.x = t < .3 ? mix(s.x, px, go) : px; f.y = mix(s.y, CY, go); f.r = s.r * (1 - go); f.k = mix(s.k, 1, go); sheet(.5 * (1 - at(t, 3.05, 3.3)) + .5 * (1 - at(t, 0, .1))); } else op(P.sheet, 0);
    const hx = t < .4 ? mix(s.x, px, io(at(t, .05, .32))) : px, rise = mix(s.up, HILL, out(at(t, 0, .2))), low = HILL * back(at(t, .12, .42)), shrink = io(at(t, 4.7, 4.92)) - .035 * Math.sin(Math.PI * at(t, 4.92, 5.12)), w = mix(W, 228, shrink), wipe = t > 3.03 ? Math.max(.045 * at(t, 3.03, 3.1), io(at(t, 3.1, 3.58)) ** 1.25) : 0;
    draw({ w, fx: hx, up: t > 3.42 ? 0 : t > .3 ? hill : rise, down: t > 3.42 ? 0 : t > .42 ? hill : low, tint: 1 - at(t, .25, .42), ring: 1 - at(t, 0, .16), strip: 1 - at(t, .1, .27), wipe });
    op(ta, 0); blurIn(tb, 1 - at(t, .05, .22)); op(tc, at(t, .5, .66) * (1 - .65 * at(pc, 80, 97)) * (1 - at(t, 3.05, 3.2)));
    const ic = t < .5 ? 1 - at(t, 0, .12) : at(pc, 6, 12), mv = io(at(t, 3.68, 3.92)), whiteAt = 3.47, cut = io(at(t, 4.0, 4.12)), roll = io(at(t, 4.12, 4.32)); cloud(mix(CLX, CX, mv), mix(1.08, 1.75, mv) * (1 - .25 * roll), t < .5 ? ic * .5 : ic * (t > 4.31 ? 0 : 1), t > whiteAt); arrows.forEach(a => a.style.strokeDashoffset = -cut); op(arrows[0].parentNode, P.cl.style.opacity); P.cloud.style.strokeDashoffset = -roll;
    const c = at(t, 4.26, 4.5), side = io(at(t, 4.74, 4.98)), pop = .55 + .45 * back(at(t, 4.26, 4.55)) + .12 * Math.sin(Math.PI * at(t, 4.4, 4.62)), k = pop * mix(1, .52, side); P.ck.style.strokeDashoffset = 1 - out(c); op(P.ck, c > 0 ? 1 : 0); P.ck.setAttribute('transform', `translate(${mix(CX, CX - 75, side)} ${CY + 1}) scale(${k})`);
    letters.forEach((l, i) => op(l, at(t, 4.8 + i * .045, 4.95 + i * .045))); op(word, t > 4.79 ? 1 : 0); set(word, { x: CX - 52, y: CY + 10 });
    const big = at(t, 3.0, 3.2), up2 = at(t, 3.68, 3.84); P.pc.textContent = `${Math.round(pc)}%`; set(P.pc, { x: px, y: mix(TOP - HILL - 22, TOP - HILL - 30, up2), 'font-size': mix(23, 27, big) }); op(P.pc, at(t, .68, .84) * (1 - up2)); P.pc.dataset.c = pc >= 100 && t > 3.12 ? 2 : pc >= 64 ? 1 : 0;
    dots.forEach((d, i) => { const b = t - 5.4 - i * .06, L = 1.15 - i * .12, k = at(b, 0, L), z = at(b, L, L + .2); op(d, b > 0 ? at(b, 0, .1) * (1 - z) : 0); d.style.strokeDasharray = z ? '2 3' : ''; set(d, { cx: CX + 86 + [0, 7, -6][i] * (1 - k * .4) + Math.sin(b * 6 + i * 2) * 1.6, cy: TOP + 6 - out(k) * [44, 52, 40][i], r: [5.5, 4, 3.2][i] * (1 + z * .8) }); });
    if (t > 4.8 && !p.told) { p.told = 1; live.textContent = `${p.name} uploaded`; }
    if (t >= 6.75 || p.skip && t > 4.95) { play = null; p.done = 1; p.ok(); }
  }
  function frame(now) { if (!svg.isConnected) { ro.disconnect(); play?.no?.(Error('closed')); return; } const dt = Math.min(.05, (now - seen) / 1000); seen = now; if (play) run(play, now); else if (!frame.end) idle(now, dt); if (!frame.end || play) requestAnimationFrame(frame); }
  const point = e => { const m = svg.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return { x: p.x, y: p.y }; };
  /* the floating sheet can be dragged in: it is the sample file */
  P.sheet.addEventListener('pointerdown', e => { if (play) return; e.preventDefault(); const p = point(e), dx = f.x - p.x, dy = f.y - p.y; P.sheet.setPointerCapture(e.pointerId); svg.classList.add('hold'); drag = { x: f.x, y: f.y };
    const mv = e => { const p = point(e); drag = { x: p.x + dx, y: p.y + dy }; }, end = e => { P.sheet.removeEventListener('pointermove', mv); P.sheet.removeEventListener('pointerup', end); P.sheet.removeEventListener('pointercancel', end); svg.classList.remove('hold'); const ok = e.type === 'pointerup' && drag && inside(drag.x, drag.y); drag = null; if (ok) sample(); }; P.sheet.addEventListener('pointermove', mv); P.sheet.addEventListener('pointerup', end); P.sheet.addEventListener('pointercancel', end); });
  P.sheet.addEventListener('click', e => e.stopPropagation());
  pill.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !play) { e.preventDefault(); pill.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  svg.addEventListener('click', e => { if (play) { e.stopPropagation(); play.skip = 1; } }, true);
  idle(seen, 0); requestAnimationFrame(frame);
  return {
    busy: () => !!play || !!frame.end,
    over(e) { if (!play) { const p = point(e); drag = { x: clamp(p.x, 20, 680), y: clamp(p.y - 20, 20, 320) }; } }, leave() { drag = null; },
    play(name, job) {
      drag = null; const ext = (name.match(/\.(\w{2,4})$/)?.[1] || 'xlsx').toUpperCase(); P.ext.textContent = ext; tc.textContent = name.length > 30 ? name.slice(0, 17) + '…' + name.slice(-10) : name; tc.style.fontSize = ''; const n = tc.getComputedTextLength(); if (n > 252) tc.style.fontSize = 28 * 252 / n + 'px';
      live.textContent = `Uploading ${name}`; if (still()) return job; P.under.append(P.sheet);
      return new Promise((ok, no) => { const p = play = { t0: performance.now(), held: 0, name, from: { ...f, up: bump }, ok: () => { frame.end = 1; ok(); }, no }; hot = bump = 0; job.then(() => p.ready = 1, e => { const fail = () => { if (play !== p) return; const t = (performance.now() - p.t0) / 1000 - p.held; if (t < 1.4) return setTimeout(fail, 60); p.why = e; p.bad = t; p.badAt = { x: f.x, y: f.y }; }; fail(); }); });
    },
    _at(t) { play.t0 = performance.now() - (t + play.held) * 1000; } // for tests
  };
}
