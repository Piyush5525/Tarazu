/* Piyush's scanner for the app: the camera reader, the lookup, and the public list of names. Built into frontend/scanner/engine.js.
   The reading loop is the one of Tarazu/frontend/scanner/lab.js, in the way of reading of V3.2 ("patient"), with the same rules and limits. */
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { FrameGate, MODES, SecondBarcode, UPRIGHT, confirmed, options, otherViews, tiltOptions } from '../../backend/scanner/core.js';
import { frameClock, takeNewFrame } from '../../backend/scanner/frame.js';
import { evenLight } from '../../backend/scanner/contrast.js';
import { otherStripes, stripes, upright } from '../../backend/scanner/stripes.js';
import { SIZES, cameraTools, keepFocusing, setLight } from '../../backend/scanner/camera.js';
import { CatalogueLoader } from '../../backend/products/catalogue.js';
import { identify } from '../../backend/products/normalize.js';
export { ScanSession } from '../../backend/products/session.js';
export { MUST_CHECK, validateCandidate } from '../../backend/products/contract.js';
export { identify };
export const MODE = 'patient', ATTEMPT_MS = 2000;

/** The public list only suggests a name. Without it scanning still works. */
export const catalogue = new CatalogueLoader(async () => { const r = await fetch(new URL('catalogue.json', import.meta.url)); if (!r.ok) throw Error('missing'); return r.text(); });
let wasm; const ready = () => wasm ??= (async () => { const r = await fetch(new URL('reader.wasm', import.meta.url)); if (!r.ok) throw Error('Missing reader'); await prepareZXingModule({ overrides: { wasmBinary: await r.arrayBuffer() }, fireImmediately: true }); })().catch(e => { wasm = null; throw e; });

const pixelsOf = c => c.getImageData(0, 0, c.canvas.width, c.canvas.height), context = () => document.createElement('canvas').getContext('2d', { willReadFrequently: true });
async function read(pixels, settings = options) {
  return (await readBarcodes(pixels, settings)).filter(r => r.isValid).map(r => { const p = r.position, four = [p.topLeft, p.topRight, p.bottomRight, p.bottomLeft], middle = k => four.reduce((s, c) => s + c[k], 0) / 4; return { text: r.text, format: String(r.format), at: { x: middle('x'), y: middle('y') } }; });
}

export class PacketReader {
  #video; #ctx = context(); #tilted = context(); #stream = null; #clock = null; #turn = 0; #last = -Infinity; // no attempt may use a frame an earlier one used
  constructor(video) { this.#video = video; }
  get isOpen() { return !!this.#stream; }
  get hasLight() { return !!this.#stream && cameraTools(this.#stream.getVideoTracks()[0]).light; }
  light(on) { return setLight(this.#stream.getVideoTracks()[0], on); }
  /** false when it was closed again in the meantime. */
  async open(onEnd = () => { }) {
    const me = ++this.#turn; await ready(); if (me !== this.#turn) return false;
    const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: SIZES.standard.width }, height: { ideal: SIZES.standard.height } } });
    if (me !== this.#turn) { media.getTracks().forEach(t => t.stop()); return false; }
    this.#stream = media; this.#video.srcObject = media; await this.#video.play(); if (me !== this.#turn) return false;
    this.#clock = frameClock(this.#video); if (!this.#clock) { this.close(); throw Object.assign(Error('frames'), { name: 'NoFrameClock' }); }
    this.#last = -Infinity; media.getVideoTracks()[0].onended = () => { if (this.#stream === media) { this.close(); onEnd(); } }; await keepFocusing(media.getVideoTracks()[0]); return me === this.#turn;
  }
  close() { this.#turn++; this.#stream?.getTracks().forEach(t => t.stop()); this.#stream = null; this.#video.srcObject = null; this.#clock?.close(); this.#clock = null; }
  /** Throws away an attempt that is running. */
  interrupt() { this.#turn++; }
  #turned(degrees) {
    const { width: w, height: h } = this.#ctx.canvas, t = this.#tilted; t.canvas.width = w; t.canvas.height = h; t.fillStyle = 'gray'; t.fillRect(0, 0, w, h); t.translate(w / 2, h / 2); t.rotate(degrees * Math.PI / 180); t.drawImage(this.#ctx.canvas, -w / 2, -h / 2); return pixelsOf(t);
  }
  #view({ degrees, even }, pixels, settings) { const p = degrees ? this.#turned(degrees) : pixels; return even ? read(new ImageData(evenLight(p.data, p.width, p.height), p.width, p.height), settings) : read(p, settings); }
  /** One attempt of at most two seconds, for one packet. null when it was interrupted.
   *  decision: 'accepted' | 'multiple' | 'second barcode' | 'none'. accepted: the raw reading, or null. seen: every raw reading. dark: nothing read and little light. */
  async attempt() {
    const id = ++this.#turn, off = () => id !== this.#turn || !this.#stream, video = this.#video, ctx = this.#ctx, canvas = ctx.canvas, { search, check, confirm, guard, patient } = MODES[MODE], gate = new FrameGate(), watch = new SecondBarcode(patient), seen = [], start = performance.now(), deadline = start + ATTEMPT_MS;
    let turn = 0, say = 'vote', light = null, decision = 'none', code = null;
    while (performance.now() < deadline) {
      await new Promise(r => requestAnimationFrame(r)); if (off()) return null; if (performance.now() >= deadline) break; if (video.readyState < 2) continue;
      const frame = takeNewFrame(video, this.#last, () => { const w = video.videoWidth, h = video.videoHeight; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } ctx.drawImage(video, 0, 0, w, h); }, this.#clock);
      if (frame === null) continue; this.#last = frame; // one camera frame, one vote
      const pixels = pixelsOf(ctx), reads = await read(pixels); if (off()) return null; say = 'vote'; let foundBy = UPRIGHT, vote = true;
      if (!reads.length) { foundBy = search[turn % search.length]; reads.push(...await this.#view(foundBy, pixels, options)); if (off()) return null; if (!reads.length) turn++; }
      if (!reads.length) light = brightness(pixels); else if (guard) say = watch.see(!!otherStripes(stripes(pixels), upright(reads[0].at, foundBy.degrees, canvas.width, canvas.height))[0]);
      const now = performance.now();
      if (now <= deadline && gate.willAccept(reads, now, frame)) { const others = []; for (const v of confirm ? otherViews(check, foundBy) : check) { others.push(...await this.#view(v, pixels, tiltOptions)); if (off()) return null; } if (confirm) vote = confirmed(reads, others); reads.push(...others); }
      seen.push(...reads); if (now > deadline) break; const r = gate.push(reads, now, frame, vote && say === 'vote');
      if (r.read) { code = r.read.code; decision = 'accepted'; break; } if (gate.several) { decision = 'multiple'; break; } if (say === 'refuse') { decision = 'second barcode'; break; }
    }
    if (decision === 'none' && watch.times) decision = 'second barcode';
    const accepted = code === null ? null : seen.find(r => { const i = identify(r); return i.ok && i.code === code; }) ?? null;
    return { decision: decision === 'accepted' && !accepted ? 'none' : decision, accepted: accepted && { text: accepted.text, format: accepted.format }, seen: seen.map(({ text, format }) => ({ text, format })), dark: !seen.length && light !== null && light < 45 };
  }
}
/** Average light of the picture, 0 to 255, from every 97th pixel. */
function brightness({ data }) { let sum = 0, n = 0; for (let i = 0; i < data.length; i += 4 * 97, n++) sum += (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8; return sum / n; }
