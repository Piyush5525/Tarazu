// Evens out light and dark areas, so a barcode under glare, in shadow or in
// pale ink keeps clear bars. Every pixel is compared with its own surroundings.
// It adds no detail: a blurred or cut-off barcode stays unreadable.
const CELL = 8, // light is measured in squares of 8 × 8 pixels,
  REACH = 2, // over this many squares to each side (40 × 40 pixels),
  GAIN = 50,
  CALM = 8; // and empty areas are kept from turning into noise

/** RGBA pixels in, a new gray RGBA array of the same size out. */
export function evenLight(data, w, h) {
  const gray = new Uint8Array(w * h),
    out = new Uint32Array(w * h),
    cw = Math.ceil(w / CELL),
    ch = Math.ceil(h / CELL),
    sum = new Float64Array(cw * ch),
    square = new Float64Array(cw * ch),
    size = new Float64Array(cw * ch);
  for (let y = 0, i = 0, p = 0; y < h; y++)
    for (let cx = 0, c = ((y / CELL) | 0) * cw; cx < cw; cx++, c++) {
      const end = Math.min(w, (cx + 1) * CELL);
      let s = 0,
        q = 0;
      for (let x = cx * CELL; x < end; x++, i++, p += 4) {
        const v = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
        gray[i] = v;
        s += v;
        q += v * v;
      }
      sum[c] += s;
      square[c] += q;
      size[c] += end - cx * CELL;
    }
  // For each square: how bright it is around it, and how much to stretch.
  const mean = new Float32Array(cw * ch),
    gain = new Float32Array(cw * ch);
  for (let cy = 0; cy < ch; cy++)
    for (let cx = 0; cx < cw; cx++) {
      let s = 0,
        q = 0,
        n = 0;
      for (let y = Math.max(0, cy - REACH); y <= Math.min(ch - 1, cy + REACH); y++)
        for (let x = Math.max(0, cx - REACH); x <= Math.min(cw - 1, cx + REACH); x++) {
          const c = y * cw + x;
          s += sum[c];
          q += square[c];
          n += size[c];
        }
      const m = s / n;
      mean[cy * cw + cx] = m;
      gain[cy * cw + cx] = GAIN / (Math.sqrt(Math.max(0, q / n - m * m)) + CALM);
    }
  // In between, both change gradually, so the squares leave no edges.
  const rowMean = new Float32Array(cw + 2),
    rowGain = new Float32Array(cw + 2);
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) / CELL - 0.5,
      y0 = Math.max(0, Math.floor(fy)),
      y1 = Math.min(ch - 1, Math.floor(fy) + 1),
      ty = fy - Math.floor(fy);
    for (let c = 0; c < cw; c++) {
      rowMean[c + 1] = mean[y0 * cw + c] * (1 - ty) + mean[y1 * cw + c] * ty;
      rowGain[c + 1] = gain[y0 * cw + c] * (1 - ty) + gain[y1 * cw + c] * ty;
    }
    rowMean[0] = rowMean[1];
    rowGain[0] = rowGain[1];
    rowMean[cw + 1] = rowMean[cw];
    rowGain[cw + 1] = rowGain[cw];
    let x = 0,
      i = y * w;
    for (let c = 0; c <= cw; c++) {
      const end = Math.min(w, c * CELL + CELL / 2),
        dm = (rowMean[c + 1] - rowMean[c]) / CELL,
        dg = (rowGain[c + 1] - rowGain[c]) / CELL,
        from = x - (c * CELL - CELL / 2) + 0.5;
      let m = rowMean[c] + dm * from,
        g = rowGain[c] + dg * from;
      for (; x < end; x++, i++, m += dm, g += dg) {
        let v = 128 + (gray[i] - m) * g;
        v = v < 0 ? 0 : v > 255 ? 255 : v | 0;
        out[i] = 0xff000000 | (v * 0x010101);
      }
    }
  }
  return new Uint8ClampedArray(out.buffer);
}
