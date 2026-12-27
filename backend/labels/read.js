// EXPERIMENT. Reads printed text in a small picture, on the device itself.
// Two PP-OCRv6 models (RapidOCR, Apache-2.0): `find` marks where text is,
// `read` turns one line into characters. This file prepares the picture and
// turns the models' numbers back into places and text.
export const WIDTH = 1280; // the framed part is brought to this width
export const REACH = 20, CALM = 2, STRETCH = 4;
const LINE = 48; // the reading model wants lines 48 pixels high
// Shorter lines than 320 and a smaller picture for sideways print were tried: faster, but fields were lost.
const PLAIN = 18, CLEAR = 0.85; // so many good characters: surely upright. So good on average: no need to try it blurred

/** RGBA to gray, scaled by averaging, so that small dots do not vanish. */
export function toGray(rgba, w, h, width = WIDTH) {
  const W = width, k = w / W, H = Math.max(32, Math.round(h / k)), out = new Float32Array(W * H);
  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114;
  const at = (x, y) => gray[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  const n = Math.max(1, Math.round(k));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let b = 0; b < n; b++)
        for (let a = 0; a < n; a++) {
          const X = (x + (a + 0.5) / n) * k - 0.5, Y = (y + (b + 0.5) / n) * (h / H) - 0.5, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
          s += (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
        }
      out[y * W + x] = s / (n * n);
    }
  return { data: out, w: W, h: H };
}
/** Three quick box blurs, close to a Gaussian. */
export function blur({ data, w, h }, sigma) {
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), n = 2 * r + 1, sums = new Float64Array(w);
  let from = data, to = new Float32Array(data.length), spare = new Float32Array(data.length);
  const swap = () => { const read = from; from = to; to = read === data ? spare : read; };
  for (let i = 0; i < 3; i++) {
    for (let y = 0, o = 0; y < h; y++, o += w) {
      let s = 0;
      for (let x = -r; x <= r; x++) s += from[o + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        to[o + x] = s / n;
        s += from[o + (x + r + 1 < w ? x + r + 1 : w - 1)] - from[o + (x > r ? x - r : 0)];
      }
    }
    swap();
    // All columns side by side, which is much faster than one after another.
    sums.fill(0);
    for (let y = -r; y <= r; y++) for (let x = 0, o = Math.min(h - 1, Math.max(0, y)) * w; x < w; x++) sums[x] += from[o + x];
    for (let y = 0, o = 0; y < h; y++, o += w) {
      const next = Math.min(h - 1, y + r + 1) * w, last = Math.max(0, y - r) * w;
      for (let x = 0; x < w; x++) { to[o + x] = sums[x] / n; sums[x] += from[next + x] - from[last + x]; }
    }
    swap();
  }
  return { data: from, w, h };
}
/** Pale print made dark. */
function darker({ data, w, h }) {
  const around = blur({ data, w, h }, 35).data, d = new Float32Array(data.length);
  for (let i = 0; i < d.length; i++) d[i] = data[i] - around[i];
  // How strong the print is around each place. Pale print next to black print
  // would disappear if the whole picture were stretched by one amount.
  const soft = blur({ data: d, w, h }, 1.5).data, near = blur({ data: soft.map(Math.abs), w, h }, REACH).data;
  for (let i = 0; i < d.length; i++) d[i] = Math.min(255, Math.max(0, 200 + (soft[i] * 160) / (CALM + STRETCH * near[i])));
  return { data: d, w, h };
}
/** Every pixel as dark as its darkest neighbour. */
function thicker({ data, w, h }) {
  const row = new Float32Array(data.length), out = new Float32Array(data.length);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) row[i] = Math.min(data[i], data[x ? i - 1 : i], data[x < w - 1 ? i + 1 : i]);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) out[i] = Math.min(row[i], row[y ? i - w : i], row[y < h - 1 ? i + w : i]);
  return { data: out, w, h };
}
/**
 * The same picture three ways: as it is, with pale print made dark, and that
 * with thicker strokes, which joins printed dots. Reading all three shows
 * where the reader is unsure.
 */
export function versions(gray) {
  const dark = darker(gray);
  return [gray, dark, thicker(dark)];
}
function sample({ data, w, h }, x, y) {
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) { x = Math.min(w - 1, Math.max(0, x)); y = Math.min(h - 1, Math.max(0, y)); }
  const x0 = Math.min(w - 2, x | 0), y0 = Math.min(h - 2, y | 0), fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return (data[i] * (1 - fx) + data[i + 1] * fx) * (1 - fy) + (data[i + w] * (1 - fx) + data[i + w + 1] * fx) * fy;
}
/** Gray picture to the three equal colour layers a model expects, -1 to 1. */
function layers(w, h, value) {
  const n = w * h, t = new Float32Array(3 * n).fill(0);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) t[i] = t[i + n] = t[i + 2 * n] = value(x, y);
  return t;
}
/** Marked areas of the finding model, as slanted boxes around one line each. */
export function boxes(map, w, h, { above = 0.3, sure = 0.5, grow = 1.6 } = {}) {
  const seen = new Uint8Array(w * h), out = [], todo = new Int32Array(w * h);
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] <= above) continue;
    let head = 0, tail = 0, sum = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
    todo[tail++] = start;
    seen[start] = 1;
    while (head < tail) {
      const i = todo[head++], x = i % w, y = (i / w) | 0;
      sum += map[i]; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const X = x + a, Y = y + b, j = Y * w + X;
          if (X >= 0 && Y >= 0 && X < w && Y < h && !seen[j] && map[j] > above) { seen[j] = 1; todo[tail++] = j; }
        }
    }
    if (tail < 12 || sum / tail < sure) continue;
    const cx = sx / tail, cy = sy / tail, vx = xx / tail - cx * cx, vy = yy / tail - cy * cy, c = xy / tail - cx * cy;
    // The slant of a short blob means nothing.
    let turn = Math.max(vx, vy) > 4 * Math.min(vx, vy) + 1 || Math.abs(c) > Math.min(vx, vy) ? 0.5 * Math.atan2(2 * c, vx - vy) : 0;
    const cos = Math.cos(turn), sin = Math.sin(turn);
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let k = 0; k < tail; k++) {
      const x = (todo[k] % w) - cx, y = ((todo[k] / w) | 0) - cy, a = x * cos + y * sin, b = y * cos - x * sin;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const W = a1 - a0 + 1, H = b1 - b0 + 1, more = (W * H * grow) / (2 * (W + H)), a = (a0 + a1) / 2, b = (b0 + b1) / 2;
    if (Math.min(W, H) < 3 || Math.abs(turn) > 0.6) continue; // upright or steep text: not supported
    out.push({ x: cx + a * cos - b * sin, y: cy + a * sin + b * cos, w: W + 2 * more, h: H + 2 * more, turn });
  }
  return out;
}
/** Only characters that Indian code print uses, so nothing else can be read. */
const ALLOWED = /^[A-Za-z0-9 .,:;/\\\-+*^#&()%'₹~]$/;
export function alphabet(characters) {
  const all = ["", ...characters, " "];
  return { all, allowed: all.map((c, i) => (i === 0 || ALLOWED.test(c) ? i : -1)).filter((i) => i >= 0) };
}
const LOOKALIKE = ["0OQD", "1IL7", "5S", "8B", "2Z", "6G"];
/** Best character per step; the same one twice in a row counts once. */
export function letters(numbers, steps, size, { all, allowed }) {
  let text = "", sum = 0, before = -1, from = 0, to = 0;
  const sure = [], alike = [], steps1 = [];
  for (let s = 0; s < steps; s++) {
    let best = 0, p = -1;
    for (const i of allowed) if (numbers[s * size + i] > p) { p = numbers[s * size + i]; best = i; }
    if (best && best !== before) {
      if (!text) from = s;
      text += all[best]; sum += p; sure.push(p); steps1.push(s);
      // Characters that look like it, if the model finds them possible here too.
      alike.push(LOOKALIKE.find((g) => g.includes(all[best]))?.split("").filter((c) => c !== all[best] && numbers[s * size + all.indexOf(c)] > 0.02).join("") ?? "");
    }
    if (best) to = s + 1;
    before = best;
  }
  const lead = text.length - text.trimStart().length;
  // How far each character is from the one before, 1 = usual. Shows a space the reader left out.
  const apart = steps1.map((s, i) => (i ? s - steps1[i - 1] : 0)), usual = [...apart.slice(1)].sort((a, b) => a - b)[(apart.length - 1) >> 1] || 1, gaps = apart.map((d) => Math.round((d / usual) * 10) / 10);
  return { text: text.trim(), alike: alike.slice(lead, lead + text.trim().length), gaps: gaps.slice(lead, lead + text.trim().length), from: from / steps, to: to / steps, score: sure.length ? sum / sure.length : 0, weakest: sure.length ? Math.min(...sure) : 0 };
}
/** Turns a picture clockwise by quarter turns. step: numbers per pixel. */
export function turnPicture({ data, w, h }, quarters, step = 1) {
  const q = ((quarters % 4) + 4) % 4;
  if (!q) return { data, w, h };
  const W = q === 2 ? w : h, H = q === 2 ? h : w, out = new data.constructor(data.length);
  for (let y = 0, o = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = q === 1 ? (h - 1 - x) * w + y : q === 2 ? (h - 1 - y) * w + (w - 1 - x) : x * w + (w - 1 - y);
      for (let c = 0; c < step; c++) out[o++] = data[i * step + c];
    }
  return { data: out, w: W, h: H };
}
/**
 * The same question to a model is asked once: answers are kept with the picture
 * they belong to, and go away with it.
 */
const kept = new WeakMap();
function once(version, key, work) {
  let known = kept.get(version);
  if (!known) kept.set(version, (known = new Map()));
  if (!known.has(key)) known.set(key, work());
  return known.get(key);
}
const sideOf = (version) => once(version, "side", () => turnPicture(version, 1));
/** All text lines the finding model marks in one version of the picture. */
const findLines = (version, find) => once(version, "lines", () => markLines(version, find));
const readLine = (version, b, read, table, flip = 0) => once(version, [b.x, b.y, b.w, b.h, b.turn, flip].join(), () => readOnce(version, b, read, table, flip));
async function markLines(version, find) {
  const { w, h } = version, k = Math.max(1, 736 / Math.min(w, h)), fw = Math.max(32, Math.round((w * k) / 32) * 32), fh = Math.max(32, Math.round((h * k) / 32) * 32), sx = w / fw, sy = h / fh;
  const map = await find(layers(fw, fh, (x, y) => sample(version, (x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5) / 127.5 - 1), [1, 3, fh, fw]);
  return boxes(map.data, fw, fh).map((b) => ({ x: b.x * sx, y: b.y * sy, w: b.w * sx, h: b.h * sy, turn: b.turn }));
}
async function readOnce(version, b, read, table, flip) {
  const scale = b.h / LINE, lw = Math.max(16, Math.ceil(b.w / scale)), W = Math.max(320, lw), cos = Math.cos(b.turn + flip), sin = Math.sin(b.turn + flip), n = W * LINE, t = new Float32Array(3 * n);
  for (let y = 0; y < LINE; y++)
    for (let x = 0; x < lw; x++) {
      const a = (x + 0.5) * scale - b.w / 2, c = (y + 0.5) * scale - b.h / 2, i = y * W + x;
      t[i] = t[i + n] = t[i + 2 * n] = sample(version, b.x + a * cos - c * sin, b.y + a * sin + c * cos) / 127.5 - 1;
    }
  const r = await read(t, [1, 3, LINE, W]);
  return letters(r.data, r.dims[1], r.dims[2], table);
}
/** How well the three longest lines read, one way up or the other. */
async function legible(version, found, models, table, flip) {
  let sum = 0;
  for (const b of found.filter((b) => b.w > 2 * b.h).sort((p, q) => q.w - p.w).slice(0, 3)) {
    const r = await readLine(version, b, models.read, table, flip);
    sum += r.text.length * r.score ** 4;
  }
  return sum;
}
const inLine = (s, l) => Math.abs(s.x - l.x) < l.w / 2 && Math.abs(s.w - l.w) < l.w / 2 && Math.abs(s.y - l.y) - (s.h + l.h) / 2 < l.w;
const CORE = 1.8; // boxes are about this much higher than the letters in them
/**
 * Which pieces found along the other direction really are sideways print: long
 * ones, and short ones such as the 30 of "30 06:30" only in line with a long one.
 */
export function sidewaysPrint(pieces) {
  // Dots of a printed code, seen from the side, look like 000 or L... and are no print.
  const real = (t) => new Set(t.replace(/[^A-Z0-9]/gi, "")).size >= 2 && t.replace(/[^A-Z0-9]/gi, "").length >= t.length / 2;
  const long = pieces.filter((s) => s.text.length >= 3 && real(s.text) && s.h > 1.5 * s.w);
  return pieces.filter((s) => long.some((l) => l === s || inLine(s, l)));
}
const better = (a, b) => (b.score > a.score ? b : a);
const upright = (b, h) => ({ x: b.y, y: h - 1 - b.x, w: b.h, h: b.w, turn: b.turn }); // a box of the picture turned by one quarter, seen in the picture
/** Sideways print, each piece as far as it can be read. Boxes as seen in the upright picture. */
async function findSideways(shown, across, models, table) {
  const h = shown[1].h, sides = [sideOf(shown[1]), sideOf(shown[0])], seen = [], all = [];
  const readBoth = async (side, b) => { const p = await readLine(side, b, models.read, table), q = await readLine(side, b, models.read, table, Math.PI); return better({ ...p, flip: 0 }, { ...q, flip: Math.PI }); };
  for (const b of await findLines(sides[0], models.find)) all.push({ b, ...upright(b, h) });
  // A tall mark no higher than a line and well inside it is part of its letters.
  const stroke = (p) => across.some((l) => p.h < 1.5 * l.h && Math.abs(p.x - l.x) < l.w / 2 - l.h && Math.abs(p.y - l.y - (p.x - l.x) * Math.tan(l.turn)) < l.h / 2);
  // Long pieces first. Short ones count only in line with a long one, so most dots are never read.
  const long = (p) => p.h > 1.5 * p.w;
  for (const p of [...all.filter(long), ...all.filter((p) => !long(p))]) {
    if (seen.some((o) => Math.abs(o.b.x - p.b.x) < (o.b.w + p.b.w) / 3 && Math.abs(o.b.y - p.b.y) < (o.b.h + p.b.h) / 4)) continue;
    if (stroke(p)) continue;
    if (!long(p) && !seen.some((l) => inLine(p, l))) continue;
    const r = await readBoth(sides[0], p.b);
    if (r.score >= 0.8 && r.text) seen.push({ ...upright(p.b, h), b: p.b, text: r.text, flip: r.flip });
  }
  const out = [];
  for (const s of sidewaysPrint(seen)) {
    // The finding model often misses the end of it. Look further along the same line.
    let b = s.b, text = s.text;
    const more = 1.4 * b.h, long = { ...b, w: b.w + 2 * more };
    for (const side of sides) {
      const r = await readLine(side, long, models.read, table, s.flip), bare = (t) => t.replace(/[^A-Z0-9]/gi, "");
      if (r.score < 0.8 || r.weakest < 0.4 || !bare(r.text).includes(bare(s.text)) || bare(r.text).length <= bare(text).length) continue;
      const [a, z] = s.flip ? [1 - r.to, 1 - r.from] : [r.from, r.to], pad = 0.25 * b.h, x0 = Math.min((a - 0.5) * long.w - pad, -s.b.w / 2), x1 = Math.max((z - 0.5) * long.w + pad, s.b.w / 2), mid = (x0 + x1) / 2;
      b = { ...s.b, x: s.b.x + mid * Math.cos(b.turn), y: s.b.y + mid * Math.sin(b.turn), w: x1 - x0 };
      text = r.text;
    }
    out.push({ ...upright(b, h), text });
  }
  return out;
}
/** Fills the letters of a sideways piece with the paper colour around it. */
export function erase(gray, strips) {
  const { w, h } = gray, data = Float32Array.from(gray.data);
  for (const s of strips) {
    const half = (s.w / CORE / 2) * 1.2, long = s.h / 2, sin = Math.sin(s.turn), cos = Math.cos(s.turn), here = [], paper = [];
    for (let y = Math.max(0, Math.floor(s.y - long - s.w)); y < Math.min(h, s.y + long + s.w); y++)
      for (let x = Math.max(0, Math.floor(s.x - s.w)); x < Math.min(w, s.x + s.w); x++) {
        const along = -(y - s.y) * cos + (x - s.x) * sin, across = (x - s.x) * cos + (y - s.y) * sin;
        if (Math.abs(along) > long || Math.abs(across) > s.w / 2) continue;
        paper.push(gray.data[y * w + x]);
        if (Math.abs(across) <= half) here.push(y * w + x);
      }
    paper.sort((a, b) => a - b);
    for (const i of here) data[i] = paper[Math.floor(paper.length * 0.6)];
  }
  return { data, w, h };
}
/**
 * Is there a gap without ink between a line and the sideways print at its end?
 * Returns where, or null. Without a gap nobody can tell what belongs to what.
 */
export function gapBefore(dark, line, s) {
  const lean = line.y - s.y, axis = s.x + lean * Math.tan(-s.turn), edge = axis - s.w / CORE / 2, tall = line.h / CORE / 2, slope = Math.tan(line.turn ?? 0);
  for (let d = 0; d <= 0.3 * line.h; d++)
    for (const x of d ? [edge - d, edge + d / 2] : [edge]) {
      let clean = true;
      for (let y = -tall; y <= tall && clean; y++) clean = sample(dark, x - y * slope, line.y + (x - line.x) * slope + y) > 130;
      if (clean) return x;
    }
  return null;
}
const beside = (line, s) => Math.min(line.y + line.h / CORE / 2, s.y + s.h / 2) - Math.max(line.y - line.h / CORE / 2, s.y - s.h / 2) > (0.3 * line.h) / CORE;
/** Blurred a little, so that printed dots join to strokes. Three strengths and treatments. */
export function softVersions(gray) {
  const soft = blur(gray, 3);
  return [soft, darker(soft), darker(blur(gray, 4))];
}
/** How much readable text a treatment of the picture gives: up to twelve lines. */
async function amount(version, found, models, table) {
  let sum = 0, all = 0;
  for (const b of [...found].sort((p, q) => q.w - p.w).slice(0, 12)) {
    const r = await readLine(version, b, models.read, table);
    sum += r.text.length * r.score ** 4;
    all += r.text.length;
  }
  return { sum, good: all ? sum / all : 0 };
}
/**
 * models: { find, read } as functions (data, dims) => { data, dims }.
 * Returns the lines from top to bottom, each with one reading per version, and
 * by how many quarter turns the picture had to be turned clockwise. A line is
 * `mixed` if sideways print touches it and there is no clean gap.
 */
export async function readText(rgba, w, h, models, table, { width = WIDTH } = {}) {
  let gray = toGray(rgba, w, h, width), shown = versions(gray), across = await findLines(shown[1], models.find);
  const asItIs = await legible(shown[1], across, models, table, 0);
  let turned = 0;
  if (asItIs <= PLAIN) {
    const side = sideOf(shown[1]), down = await findLines(side, models.find);
    const ways = [
      [0, 1.2 * asItIs], // as it is, unless another way is clearly better
      [1, await legible(side, down, models, table, 0)],
      [2, await legible(shown[1], across, models, table, Math.PI)],
      [3, await legible(side, down, models, table, Math.PI)],
    ];
    turned = ways.sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  }
  if (turned) {
    const p = turnPicture({ data: rgba, w, h }, turned, 4);
    gray = toGray(p.data, p.w, p.h, width);
    shown = versions(gray);
    across = await findLines(shown[1], models.find);
  }
  // Dotted print reads better blurred, fine print does not. Try both and keep the better one.
  const plain = await amount(shown[1], across, models, table);
  let dotted = false;
  if (plain.good < CLEAR || plain.sum <= 40) {
    const soft = blur(gray, 3), dark = darker(soft), softly = await findLines(dark, models.find);
    dotted = (await amount(dark, softly, models, table)).sum > 1.05 * plain.sum;
    if (dotted) { shown = [soft, dark, darker(blur(gray, 4))]; across = softly; }
  }
  const dark = shown[1], strips = await findSideways(shown, across, models, table);
  if (strips.length) { gray = erase(gray, strips); shown = dotted ? softVersions(gray) : versions(gray); across = null; }
  const first = shown[1], found = [];
  // Pale print shows best in the second version, normal print in the first.
  for (const box of [...(across ?? (await findLines(shown[1], models.find))), ...(await findLines(shown[0], models.find))])
    if (!found.some((f) => Math.abs(f.y - box.y) < Math.max(f.h, box.h) / 2 && Math.min(f.x + f.w / 2, box.x + box.w / 2) - Math.max(f.x - f.w / 2, box.x - box.w / 2) > 0.3 * Math.min(f.w, box.w))) found.push(box);
  const lines = [];
  const readAll = async (b) => { const out = []; for (const version of shown) out.push(await readLine(version, b, models.read, table)); return out; };
  for (let b of found.sort((p, q) => p.y - q.y)) {
    let mixed = false, readings, cut = false;
    const endAt = (s) => {
      const x = gapBefore(dark, b, s), left = b.x - b.w / 2;
      if (x === null) return void (mixed = true);
      if (x >= b.x + b.w / 2 || x < b.x) return;
      const w = x - left;
      b = { ...b, x: left + w / 2, y: b.y + (left + w / 2 - b.x) * Math.tan(b.turn), w };
      cut = true;
    };
    for (const s of strips) if (beside(b, s) && s.x > b.x && s.x - s.w / 2 < b.x + b.w / 2 + 0.3 * b.h) endAt(s);
    readings = await readAll(b);
    // Sideways print that nothing else gave away: read the end of a code once more, turned.
    if (!cut && !mixed && readings.some((r) => /^[A-Z0-9][A-Z0-9^*\-]{4,}$/.test(r.text))) {
      const right = b.x + b.w / 2 - 0.5 * b.h, end = { x: right, y: b.y + (right - b.x) * Math.tan(b.turn), w: 0.85 * b.h, h: b.h, turn: b.turn };
      const sideBox = { x: first.h - 1 - end.y, y: end.x, w: end.h, h: end.w, turn: b.turn };
      for (const version of [shown[1], shown[0]]) {
        const t = sideOf(version), r = better(await readLine(t, sideBox, models.read, table), await readLine(t, sideBox, models.read, table, Math.PI));
        if (/^[0-9:]{2,}$/.test(r.text) && r.score >= 0.85) { endAt(end); if (cut) readings = await readAll(b); break; }
      }
    }
    lines.push({ x: b.x - b.w / 2, y: b.y, w: b.w, h: b.h, mixed, readings });
  }
  return { lines, width: first.w, height: first.h, turned, dotted, sideways: strips.map((s) => s.text) };
}
