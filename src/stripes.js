/**
 * Finds places that look like a barcode, whether or not it can be read. Used
 * only to refuse: a second barcode in view means that no packet is chosen.
 * It never helps to accept a code.
 *
 * Bars all run the same way and change from dark to light many times. Printed
 * text changes in every direction, and an edge or a fold changes only once.
 */
export const STRIPES = {
  cell: 8, // cells of 8 × 8 pixels, on a picture half the size
  sameWay: 0.8, // 0: every direction, 1: all in one direction
  contrast: 6, // mean change from pixel to pixel
  across: 40, // least length over the bars, in half-size pixels
  along: 20, // least length of the bars
  changes: 24, // least dark-light changes on the best line over the bars; EAN-8 has 44
};
/** Half-size grey picture. */
function grey({ data, width, height }) {
  const w = width >> 1, h = height >> 1, g = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * 2 * width + x * 2) * 4, j = i + width * 4;
      g[y * w + x] = (data[i] + data[i + 4] + data[j] + data[j + 4]) * 0.075 + (data[i + 1] + data[i + 5] + data[j + 1] + data[j + 5]) * 0.1475 + (data[i + 2] + data[i + 6] + data[j + 2] + data[j + 6]) * 0.0275;
    }
  return { g, w, h };
}
/** @returns {{x,y,angle,across,along,changes}[]} in full-size pixels; angle: direction over the bars */
export function stripes(pixels, o = STRIPES) {
  const { g, w, h } = grey(pixels), S = o.cell, cw = Math.floor(w / S), ch = Math.floor(h / S), n = cw * ch;
  const xx = new Float32Array(n), yy = new Float32Array(n), xy = new Float32Array(n);
  for (let y = 1; y < ch * S - 1; y++)
    for (let x = 1; x < cw * S - 1; x++) {
      const i = y * w + x, a = g[i + 1] - g[i - 1], b = g[i + w] - g[i - w], c = Math.floor(y / S) * cw + Math.floor(x / S);
      xx[c] += a * a; yy[c] += b * b; xy[c] += a * b;
    }
  // Each cell together with its neighbours: one cell alone holds few bars.
  const good = new Uint8Array(n), way = new Float32Array(n);
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      let A = 0, B = 0, C = 0, k = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(ch - 1, y + 1); v++)
        for (let u = Math.max(0, x - 1); u <= Math.min(cw - 1, x + 1); u++) { const c = v * cw + u; A += xx[c]; B += yy[c]; C += xy[c]; k++; }
      const c = y * cw + x, sum = A + B;
      if (Math.sqrt(sum / (k * S * S)) < o.contrast * 2) continue;
      if (Math.hypot(A - B, 2 * C) / sum < o.sameWay) continue;
      good[c] = 1; way[c] = Math.atan2(2 * C, A - B) / 2;
    }
  const out = [], seen = new Uint8Array(n);
  const differ = (a, b) => { const d = Math.abs(a - b) % Math.PI; return Math.min(d, Math.PI - d); };
  for (let s = 0; s < n; s++) {
    if (!good[s] || seen[s]) continue;
    const list = [s]; seen[s] = 1;
    for (let k = 0; k < list.length; k++) {
      const c = list[k], x = c % cw, y = (c / cw) | 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(ch - 1, y + 1); v++)
        for (let u = Math.max(0, x - 1); u <= Math.min(cw - 1, x + 1); u++) { const d = v * cw + u; if (good[d] && !seen[d] && differ(way[c], way[d]) < 0.26) { seen[d] = 1; list.push(d); } }
    }
    if (list.length < 6) continue;
    let mx = 0, my = 0, p = 0, q = 0;
    for (const c of list) { mx += (c % cw) + 0.5; my += ((c / cw) | 0) + 0.5; p += Math.cos(2 * way[c]); q += Math.sin(2 * way[c]); }
    mx = (mx / list.length) * S; my = (my / list.length) * S;
    const angle = Math.atan2(q, p) / 2, dx = Math.cos(angle), dy = Math.sin(angle);
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const c of list) { const x = ((c % cw) + 0.5) * S - mx, y = (((c / cw) | 0) + 0.5) * S - my, a = x * dx + y * dy, b = -x * dy + y * dx; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const across = a1 - a0 + S, along = b1 - b0 + S;
    if (across < o.across || along < o.along) continue;
    // Count the changes on five lines over the bars; the best one counts.
    let changes = 0;
    for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const b = b0 + (b1 - b0) * f, v = [];
      for (let a = a0 - S / 2; a <= a1 + S / 2; a += 0.5) { const x = mx + a * dx - b * dy, y = my + a * dy + b * dx, X = x | 0, Y = y | 0; if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1) continue; const e = x - X, r = y - Y, i = Y * w + X; v.push((g[i] * (1 - e) + g[i + 1] * e) * (1 - r) + (g[i + w] * (1 - e) + g[i + w + 1] * e) * r); }
      let up = 0, last = v[0] ?? 0, m = 0; // a change counts once it is larger than the contrast
      for (const z of v) if (up >= 0 ? z > last : z < last) last = z; else if (Math.abs(z - last) > o.contrast * 1.5) { up = z > last ? 1 : -1; last = z; m++; }
      changes = Math.max(changes, m);
    }
    if (changes >= o.changes) out.push({ x: mx * 2, y: my * 2, angle, across: across * 2, along: along * 2, changes });
  }
  return out;
}
/**
 * Barcode-like places other than the one that was read. `at` is the middle of
 * the barcode that was read, in the same pixels. Of the places around it only
 * the smallest is that barcode. A larger one can hold print next to it, or a
 * second barcode, so it counts as another place.
 */
export function otherStripes(found, at) {
  const own = found.filter((s) => {
    const x = at.x - s.x, y = at.y - s.y, c = Math.cos(s.angle), d = Math.sin(s.angle);
    return Math.abs(x * c + y * d) <= s.across / 2 + 16 && Math.abs(-x * d + y * c) <= s.along / 2 + 16;
  }).sort((a, b) => a.across * a.along - b.across * b.along)[0];
  return found.filter((s) => s !== own);
}
/** A point in a view turned by `degrees`, back in the upright frame. */
export function upright({ x, y }, degrees, width, height) {
  const r = (-degrees * Math.PI) / 180, a = x - width / 2, b = y - height / 2;
  return { x: a * Math.cos(r) - b * Math.sin(r) + width / 2, y: a * Math.sin(r) + b * Math.cos(r) + height / 2 };
}
