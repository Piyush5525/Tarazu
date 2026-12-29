/* Reusable pieces: motion, charts, dialogs. Nothing here knows about the shop. */
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const root = document.documentElement;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const still = () => root.hasAttribute('data-still') || matchMedia('(prefers-reduced-motion:reduce)').matches;
const rs = p => { const n = Math.abs(p) / 100; return (p < 0 ? '−₹' : '₹') + n.toLocaleString('en-IN', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 }); };
const int = n => Math.round(n).toLocaleString('en-IN');
const short = p => { const n = p / 100; return n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)}L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}k` : `₹${Math.round(n)}`; };
const FMT = { rs: n => rs(Math.round(n / 100) * 100), rsx: rs, int };
const words = t => t.split(' ').map((w, i) => `<span style="--i:${i}">${esc(w)} </span>`).join('');

/* numbers count up, or roll from the last value shown */
const last = {};
const num = (n, f = 'int', k = '') => `<span class="num" data-n="${n}" data-f="${f}" data-k="${k}">${k in last && !still() ? FMT[f](last[k]) : still() ? FMT[f](n) : FMT[f](0)}</span>`;
function count(el, wait = 0) {
  if (el._n) return; el._n = 1;
  const to = +el.dataset.n, k = el.dataset.k, f = FMT[el.dataset.f], from = k in last ? last[k] : 0, end = () => el.textContent = f === FMT.rs ? rs(to) : f(to);
  if (k) last[k] = to;
  if (still() || document.hidden || from === to) return end();
  const t0 = performance.now() + wait, dur = 1150;
  const tick = t => { if (!el.isConnected) return; const p = Math.max(0, Math.min(1, (t - t0) / dur)); if (p >= 1) return end(); el.textContent = f(from + (to - from) * (1 - (1 - p) ** 4)); requestAnimationFrame(tick); };
  requestAnimationFrame(tick); setTimeout(() => el.isConnected && end(), wait + dur + 400);
}
/* cards start moving when they scroll into view */
let watch;
function enter(main, first) {
  watch?.disconnect(); main.classList.toggle('go', first);
  const cards = $$('.card', main), start = (c, i) => { if (c.classList.contains('on')) return; c.style.setProperty('--i', i); c.classList.add('on'); $$('.num', c).forEach(n => count(n, first ? i * 110 + 380 : 0)); setTimeout(() => $$('.bars', c).forEach(b => b._play?.()), first && !still() ? i * 110 + 620 : 20); };
  cards.forEach(c => { [...c.children].forEach((x, j) => x.style.setProperty('--j', j)); $$('.stat', c).forEach((x, j) => x.style.setProperty('--j', j + 1)); $$('tbody tr', c).forEach((x, j) => x.style.setProperty('--j', j)); });
  if (!first) return cards.forEach((c, i) => start(c, i));
  let n = 0, reset;
  watch = new IntersectionObserver(es => { es.filter(e => e.isIntersecting).forEach(e => { start(e.target, n++); watch.unobserve(e.target); }); clearTimeout(reset); reset = setTimeout(() => n = 0, 250); }, { threshold: .04 });
  cards.forEach(c => watch.observe(c));
}
/* a dark pill that slides to whichever button is active */
function slide(box, on) {
  if (!box) return; let s = $(':scope>.slide', box); const fresh = !s;
  if (fresh) { s = document.createElement('i'); s.className = 'slide'; box.prepend(s); }
  if (!on) { s.style.opacity = 0; return; }
  const hidden = s.style.opacity === '0'; if (fresh || hidden) s.style.transition = 'none';
  Object.assign(s.style, { width: on.offsetWidth + 'px', height: on.offsetHeight + 'px', transform: `translate(${on.offsetLeft}px,${on.offsetTop}px)`, opacity: 1 });
  if (fresh || hidden) { s.offsetWidth; s.style.transition = ''; }
}
const seg = (name, list, on, label) => `<div class="seg" role="group" aria-label="${label}" data-seg="${name}">${list.map(([v, t]) => `<button data-act="${name}:${v}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;
const segAt = {};
function segs(r = document) {
  $$('.seg', r).forEach(b => {
    const on = $('[aria-pressed=true]', b), was = segAt[b.dataset.seg]; if (!on) return;
    if (was && !$('.slide', b)) { const s = document.createElement('i'); s.className = 'slide'; s.style.cssText = was; b.prepend(s); s.offsetWidth; }
    slide(b, on); segAt[b.dataset.seg] = $('.slide', b).style.cssText;
  });
}
addEventListener('resize', () => { slide($('#menu'), $('#menu [aria-current]')); segs(); });

/* bar graph. rows: {label, tip, parts:[[class, value]], now, act}. Bars keep their height when the numbers change. */
const kept = {};
function bars(el, rows, k) {
  const max = Math.max(1, ...rows.map(r => r.parts.reduce((s, p) => s + p[1], 0)));
  const step = [1, 2, 2.5, 5, 10].map(x => x * 10 ** Math.floor(Math.log10(max / 4))).find(x => x * 4 >= max) || max / 4, top = step * 4;
  const old = kept[k], every = Math.ceil(rows.length / (el.clientWidth < 520 ? 8 : 16));
  el.innerHTML = `<div class="ax">${[0, 1, 2, 3, 4].map(i => `<span style="bottom:${i * 25}%">${short(step * i)}</span>`).join('')}</div><div class="plot">${rows.map((r, i) => `<${r.act ? `button data-act="${r.act}"` : 'div'} class="b${r.now ? ' now' : ''}${r.pick ? ' pick' : ''}" style="--k:${i}" data-i="${i}" aria-label="${esc(r.tip.replace(/<[^>]+>/g, ' '))}">${r.parts.map(([c], j) => `<i class="${c}" style="height:${old?.[i]?.[j] ?? 0}px"></i>`).join('')}<em>${i % every ? '&nbsp;' : r.label}</em></${r.act ? 'button' : 'div'}>`).join('')}</div><div class="bt"></div>`;
  const plot = $('.plot', el), bt = $('.bt', el);
  el._play = () => { const H = plot.clientHeight - 34; kept[k] = rows.map((r, i) => r.parts.map(([, v], j) => { const h = v ? Math.max(3, v / top * H) : 0, x = plot.children[i]?.children[j]; if (x) x.style.height = h + 'px'; return h; })); };
  const show = b => { if (!b) return bt.classList.remove('v'); const r = rows[b.dataset.i], hs = r.parts.reduce((s, p) => s + p[1], 0) / top * (plot.clientHeight - 34); bt.innerHTML = r.tip; const w = bt.offsetWidth / 2; bt.style.left = Math.min(el.clientWidth - w, Math.max(w, plot.offsetLeft + b.offsetLeft + b.offsetWidth / 2)) + 'px'; bt.style.top = Math.max(bt.offsetHeight - 6, plot.clientHeight - 34 - hs - 8) + 'px'; bt.classList.add('v'); };
  plot.onpointerover = e => show(e.target.closest('.b')); plot.onpointerleave = () => show(); plot.onfocusin = e => show(e.target.closest('.b')); plot.onfocusout = () => show();
}
/* line graph that bends from the old shape to the new one */
const curve = {};
function area(svg, now, old, ends) {
  const N = 48, fit = a => Array.from({ length: N }, (_, i) => { if (!a.length) return 0; const x = i / (N - 1) * (a.length - 1), f = Math.floor(x); return a[f] + ((a[f + 1] ?? a[f]) - a[f]) * (x - f); });
  const W = svg.clientWidth || 600, F = Math.max(220, svg.clientHeight), H = F - 30, max = Math.max(1, ...now, ...old) * 1.1, to = [fit(now), fit(old)].map(a => a.map(v => v / max)), first = !curve.v, from = curve.v || [Array(N).fill(0), Array(N).fill(0)];
  svg.setAttribute('viewBox', `0 0 ${W} ${F}`);
  svg.innerHTML = `${[0, .5, 1].map(y => `<line x1="0" x2="${W}" y1="${H - y * (H - 10)}" y2="${H - y * (H - 10)}"/>`).join('')}<path class="wash"/><path class="old"/><path class="now"/><text x="0" y="${F - 6}">${ends[0]}</text><text x="${W}" y="${F - 6}" text-anchor="end">${ends[1]}</text>`;
  const line = a => a.map((v, i) => `${i ? 'L' : 'M'}${(i / (N - 1) * W).toFixed(1)} ${(H - v * (H - 10)).toFixed(1)}`).join('');
  const draw = p => { const at = to.map((a, j) => a.map((v, i) => from[j][i] + (v - from[j][i]) * p)); $('.now', svg).setAttribute('d', line(at[0])); $('.old', svg).setAttribute('d', old.length ? line(at[1]) : ''); $('.wash', svg).setAttribute('d', line(at[0]) + `L${W} ${H}L0 ${H}Z`); };
  curve.v = to; if (still() || document.hidden) return draw(1);
  const t0 = performance.now() + (first ? 700 : 0); const tick = t => { if (!svg.isConnected) return; const p = Math.max(0, Math.min(1, (t - t0) / 900)); draw(1 - (1 - p) ** 4); if (p < 1) requestAnimationFrame(tick); }; draw(0); requestAnimationFrame(tick);
}
/* ring graph */
let ringAt = {};
function ring(el, parts, mid) {
  const R = 41, C = 2 * Math.PI * R, sum = parts.reduce((s, p) => s + p.v, 0) || 1; let at = 0;
  const arcs = parts.map(p => { const len = p.v / sum * C, a = { n: p.n, c: p.c, len: Math.max(0, len - (len > 4 ? 2 : 0)), off: -at }; at += len; return a; });
  el.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${arcs.map(a => { const o = ringAt[a.n] || { len: 0, off: 0 }; return `<circle cx="50" cy="50" r="${R}" style="stroke:${a.c};stroke-dasharray:${o.len} ${C};stroke-dashoffset:${o.off}"/>`; }).join('')}</svg><div>${mid}</div>`;
  el.offsetWidth; const go = () => $$('circle', el).forEach((c, i) => { c.style.strokeDasharray = `${arcs[i].len} ${C}`; c.style.strokeDashoffset = arcs[i].off; });
  Object.keys(ringAt).length || still() ? go() : setTimeout(go, 650); ringAt = Object.fromEntries(arcs.map(a => [a.n, a]));
}

/* light/dark and colour changes pour over the page like liquid */
let pouring;
function pour(change, from) {
  if (pouring) return; if (from?.closest('#pop')) from = $('#rail [data-act=paint]').offsetWidth ? $('#rail [data-act=paint]') : $('#me');
  const r = from?.getBoundingClientRect?.() || { left: innerWidth / 2, top: 0, width: 0, height: 0 };
  if (!document.startViewTransition || still()) return change();
  const x = r.left + r.width / 2, y = r.top + r.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const shape = t => { const w = .24 * (1 - t) + .05; return `polygon(${Array.from({ length: 64 }, (_, i) => { const a = i / 64 * 2 * Math.PI, d = far * 1.45 * t * (1 + w * Math.sin(3 * a + 5 * t) + w * .55 * Math.sin(5 * a - 4 * t)); return `${(x + d * Math.cos(a)).toFixed(1)}px ${(y + d * Math.sin(a)).toFixed(1)}px`; }).join(',')})`; };
  pouring = true; const v = document.startViewTransition(change);
  v.ready.then(() => root.animate({ clipPath: Array.from({ length: 19 }, (_, i) => shape((i / 18) ** 1.35)) }, { duration: 820, easing: 'cubic-bezier(.4,.1,.4,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => { });
  v.finished.finally(() => pouring = false);
}

/* dialogs, drop-down panels, messages, name labels */
function dialog(html, { w = 560, cls = 'dlg', label = '', close } = {}) {
  hidePop(); const d = document.createElement('dialog'); d.className = cls; d.style.setProperty('--dw', w + 'px'); d.setAttribute('aria-label', label); d.innerHTML = html;
  document.body.append(d); d.showModal(); const born = performance.now();
  d.done = () => { if (d._bye) return; d._bye = 1; close?.(); d.classList.add('bye'); setTimeout(() => { d.close(); ['#toast', '#chat'].forEach(q => $(q).parentNode === d && document.body.append($(q))); d.remove(); }, still() ? 0 : 180); };
  d.addEventListener('cancel', e => { e.preventDefault(); d.done(); }); d.addEventListener('pointerdown', e => { if (e.target === d && cls === 'dlg' && performance.now() - born > 600) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.done(); } });
  segs(d); $$('.num', d).forEach(n => count(n, 150)); return d;
}
const head = t => `<header><h2>${t}</h2><button class="ib" data-act="close" aria-label="Close">${icon('x')}</button></header>`;
let popFrom;
function pop(btn, html) {
  const p = $('#pop'); if (popFrom === btn) return hidePop(); hidePop(); popFrom = btn; btn.setAttribute('aria-expanded', true);
  p.innerHTML = html; p.hidden = false; const me = !!$('.acct', p); $$('.lines>*', p).forEach((x, i) => x.style.setProperty('--j', i));
  const r = btn.getBoundingClientRect(); if (btn.closest('.rail')) { p.style.top = r.top - 8 + 'px'; p.style.left = r.right + 16 + 'px'; $('#tip').hidden = true; return; }
  p.style.top = r.bottom + 10 + 'px'; p.style.left = Math.max(12, Math.min(innerWidth - p.offsetWidth - 12, me ? r.right - p.offsetWidth : r.right - p.offsetWidth + 40)) + 'px';
}
function hidePop() { $('#pop').hidden = true; popFrom?.setAttribute('aria-expanded', false); popFrom = null; }
function toast(text, act, label) {
  const t = $('#toast'); ($$('dialog[open]').at(-1) || document.body).append(t); const x = document.createElement('div'); x.append(text); if (act) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { x.remove(); act(); }; x.append(b); }
  t.replaceChildren(x); setTimeout(() => x.remove(), act ? 7000 : 3600);
}
function tips() {
  const t = $('#tip'), hide = () => t.hidden = true;
  const show = e => { const b = e.target.closest?.('[data-tip]'); if (!b) return hide(); const r = b.getBoundingClientRect(); t.textContent = b.dataset.tip; t.hidden = false; t.style.left = r.right + 14 + 'px'; t.style.top = r.top + r.height / 2 - 17 + 'px'; };
  addEventListener('pointerover', e => e.pointerType === 'mouse' && show(e)); addEventListener('focusin', e => e.target.matches?.(':focus-visible') && show(e)); addEventListener('focusout', hide); addEventListener('scroll', hide, { passive: true });
}
