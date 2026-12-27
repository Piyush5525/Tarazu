// EXPERIMENT. One pack at a time: photo, frame, read, compare with the pack.
// The photo stays in this page's memory. Nothing is saved, sent or uploaded.
import { FIELDS, suggest } from "../../backend/labels/code.js";
const BUILD = "V5.7-lab-1", $ = (id) => document.getElementById(id), canvas = $("photo"), ctx = canvas.getContext("2d", { willReadFrequently: true });
const NAMES = { mrp: "MRP", made: "Made or packed on", bestBefore: "Best before", expiry: "Expiry / use by", batch: "Batch number" };
const MARKS = { correct: "Correct", wrong: "Wrong", unread: "Unread", notPrinted: "Not printed" };
const WARN = { YEAR_LOOKS_WRONG: "This year looks wrong. Check it.", BEFORE_IT_WAS_MADE: "This is before the pack was made. Check it.", COULD_BE_ANOTHER: "Look closely.", CODE_UNCLEAR: "A code was found, but every reading was different. Read it from the pack.", DATE_NOT_CLEAN: "At least one reading had a year with three digits. Compare this date with the pack.", NO_RUPEE_SIGN: "The ₹ sign was not read. Check the first digit.", PRICE_UNCLEAR: "A price is there, but its first or last digit is not clear. Read it from the pack.", SIDEWAYS_PRINT_TOUCHES: "Sideways print touches this code. Read it from the pack." };
const session = crypto.randomUUID(), attempts = [];
let image = null, frame = null, current = null, busy = false, task = 0, engine = null;
const status = (t) => ($("status").textContent = t);
const month = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const show = (f, v) => f === "mrp" ? "₹" + (v / 100).toFixed(2) : /^\d{4}-\d{2}(-\d{2})?$/.test(v) ? v.split("-").reverse().map((x, i, a) => (i === a.length - 2 ? month[x - 1] : x)).join(" ") : v;

// ---- the reader, in its own thread
const worker = new Worker("worker.js", { type: "module" }), waiting = new Map();
worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); };
worker.onerror = () => { for (const done of waiting.values()) done({ ok: false, error: "the reader could not start" }); waiting.clear(); };
const ask = (message, move = []) => new Promise((done) => { const id = ++task; waiting.set(id, done); worker.postMessage({ id, ...message }, move); });
const loading = ask({}).then((r) => { engine = r; status(r.ok ? "Reader ready. Take a photo of the code box." : "The reader did not load: " + r.error + ". Reload the page."); controls(); });

// ---- photo and frame
function controls() {
  $("read").disabled = busy || !frame || !engine?.ok || !!current;
  $("turn").disabled = busy || !image || !!current;
  for (const id of ["take", "choose"]) $(id).disabled = busy || !!current;
  $("save").disabled = !attempts.length;
  $("count").textContent = attempts.length + (attempts.length === 1 ? " attempt" : " attempts");
}
function draw() {
  ctx.drawImage(image, 0, 0);
  if (!frame) return;
  const { x, y, w, h } = frame, { width: W, height: H } = canvas;
  ctx.fillStyle = "rgba(0,0,0,.5)";
  for (const r of [[0, 0, W, y], [0, y + h, W, H - y - h], [0, y, x, h], [x + w, y, W - x - w, h]]) ctx.fillRect(...r);
  ctx.strokeStyle = "#ffd23f";
  ctx.lineWidth = Math.max(4, W / 200);
  ctx.strokeRect(x, y, w, h);
}
function place(picture) {
  image = picture;
  canvas.width = picture.width;
  canvas.height = picture.height;
  frame = null;
  canvas.hidden = false;
  $("result").replaceChildren();
  draw();
  controls();
}
async function open(input) {
  const file = input.files[0];
  input.value = "";
  if (!file) return;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
    const c = new OffscreenCanvas(Math.round(bitmap.width * k), Math.round(bitmap.height * k));
    c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
    bitmap.close();
    place(c);
    status("Now draw a frame: put a finger on one corner of the code box and pull to the opposite corner.");
  } catch {
    status("This picture cannot be opened. Take another one.");
  }
}
$("take").onclick = () => $("camera").click();
$("choose").onclick = () => $("file").click();
$("camera").onchange = () => open($("camera"));
$("file").onchange = () => open($("file"));
$("turn").onclick = () => {
  const c = new OffscreenCanvas(image.height, image.width), g = c.getContext("2d");
  g.translate(c.width, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(image, 0, 0);
  place(c);
  status("Turned. Draw the frame again.");
};
let from = null;
const point = (e) => { const r = canvas.getBoundingClientRect(); return { x: Math.min(canvas.width, Math.max(0, ((e.clientX - r.left) * canvas.width) / r.width)), y: Math.min(canvas.height, Math.max(0, ((e.clientY - r.top) * canvas.height) / r.height)) }; };
canvas.onpointerdown = (e) => { if (busy || current) return; from = point(e); canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = (e) => {
  if (!from) return;
  const p = point(e);
  frame = { x: Math.round(Math.min(from.x, p.x)), y: Math.round(Math.min(from.y, p.y)), w: Math.round(Math.abs(p.x - from.x)), h: Math.round(Math.abs(p.y - from.y)) };
  draw();
};
canvas.onpointerup = canvas.onpointercancel = () => {
  if (!from) return;
  from = null;
  if (frame && (frame.w < 80 || frame.h < 40)) { frame = null; status("That frame is too small. Draw it around the whole code box."); }
  else if (frame) status(frame.w * frame.h > 0.45 * canvas.width * canvas.height ? "This frame is large. Draw it again around only the lines with MRP, dates and batch. If they fill the photo, tap Read." : "Frame set. Tap Read, or draw it again.");
  draw();
  controls();
};

// ---- read and compare
$("read").onclick = async () => {
  busy = true;
  controls();
  status("Reading…");
  const { x, y, w, h } = frame, clean = new OffscreenCanvas(w, h), g = clean.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, x, y, w, h, 0, 0, w, h);
  const pixels = g.getImageData(0, 0, w, h).data.buffer, start = performance.now(), r = await ask({ pixels, w, h }, [pixels]);
  busy = false;
  if (!r.ok) { status("Reading failed: " + r.error + ". Nothing recorded."); return controls(); }
  const s = suggest(r.lines, { height: r.height });
  current = { attempt: attempts.length + 1, pack: $("pack").value.trim() || null, frame: { ...frame, photoWidth: canvas.width, photoHeight: canvas.height }, turned: r.turned, sideways: r.sideways, dotted: r.dotted, size: [r.width, r.height], places: r.lines.map((l) => [l.x, l.y, l.w, l.h].map(Math.round).concat(l.mixed ? "mixed" : [])), readMs: r.readMs, work: r.work, waitedMs: Math.round(performance.now() - start), suggestions: s, text: r.lines.map((l) => l.readings), marks: {}, printed: {}, chosen: {} };
  results(clean, r, s);
  controls();
  status((r.turned ? "The photo was turned for reading. " : "") + (r.lines.length > 25 ? "The frame held " + r.lines.length + " lines, so small print may be missed. " : "") + "Compare every field with the real pack and mark it. " + (r.readMs / 1000).toFixed(1) + " s.");
};
const add = (parent, tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; parent.append(e); return e; };
function results(clean, r, s) {
  const out = $("result");
  out.replaceChildren();
  const view = add(out, "canvas", undefined, "part");
  const g = view.getContext("2d"), half = r.turned % 2;
  view.width = half ? clean.height : clean.width;
  view.height = half ? clean.width : clean.height;
  g.translate(view.width / 2, view.height / 2);
  g.rotate((r.turned * Math.PI) / 2);
  g.drawImage(clean, -clean.width / 2, -clean.height / 2);
  const boxes = {}; // per field: how to put a chosen value in and take it out again
  for (const f of FIELDS) {
    const list = s.fields[f], box = add(out, "fieldset", undefined, "field " + (list.length ? "found" : "none"));
    box.id = "f-" + f;
    add(box, "legend", NAMES[f]);
    add(box, "div", list.length ? show(f, list[0].value) : "Not read", "value");
    if (list.length) add(box, "small", `Printed text as read: “${list[0].raw}”. ${list[0].votes} of ${s.versions} readings, ${list[0].how}.`);
    if (list.length > 1) add(box, "small", "Other readings: " + list.slice(1).map((o) => show(f, o.value)).join(", "), "warn");
    if (f === "batch" && list.length && /[0OQD]/.test(list[0].value)) add(box, "small", "0, O, Q and D look alike to the reader. Check each one on the pack.", "warn");
    for (const w of s.warnings.filter((w) => w.field === f)) add(box, "small", (w.value === null ? "" : show(f, w.value) + ": ") + WARN[w.code], "warn");
    if (s.unnamed.some((o) => o.for.includes(f))) add(box, "small", "It may be in the list “Found, but not sure what it is” below.");
    const pick = add(box, "label", "You chose this. Correct any wrong character: ", "pick");
    pick.hidden = true;
    const own = add(pick, "input");
    own.autocomplete = "off";
    own.oninput = () => { if (current.chosen[f]) current.chosen[f].final = own.value.trim() || null; };
    add(pick, "small", "Counted as unread, because the page did not name it by itself.");
    boxes[f] = {
      put(o) {
        const text = o.kind === "price" ? (o.value / 100).toFixed(2) : o.value;
        row.querySelector("[data-mark=unread]").click();
        current.chosen[f] = { found: text, votes: o.votes, final: text };
        own.value = text;
        pick.hidden = false;
        printed.hidden = true;
        delete current.printed[f];
        input.value = "";
      },
      clear() {
        delete current.chosen[f];
        pick.hidden = true;
        for (const b of out.querySelectorAll(`[data-for="${f}"]`)) b.setAttribute("aria-pressed", "false");
      },
    };
    const row = add(box, "div", undefined, "marks");
    for (const m of list.length ? ["correct", "wrong", "notPrinted"] : ["unread", "notPrinted"]) {
      const b = add(row, "button", MARKS[m], "alt");
      b.type = "button";
      b.dataset.mark = m;
      b.setAttribute("aria-pressed", "false");
      b.onclick = () => {
        // A value for something that is not printed is a wrong value.
        if (current.chosen[f] && m === "unread") return;
        boxes[f].clear();
        current.marks[f] = m;
        for (const o of row.children) o.setAttribute("aria-pressed", String(o === b));
        printed.hidden = m !== "wrong" && m !== "unread";
        done.disabled = FIELDS.some((k) => !current.marks[k]);
      };
    }
    const printed = add(box, "label", "What the pack says, if you can read it (optional) ");
    printed.hidden = true;
    const input = add(printed, "input");
    input.autocomplete = "off";
    input.oninput = () => (current.printed[f] = input.value.trim() || null);
  }
  if (s.unnamed.length) {
    const box = add(out, "fieldset", undefined, "field");
    box.id = "unnamed";
    add(box, "legend", "Found, but not sure what it is");
    add(box, "small", "The pack has no clear heading for these. Look at the pack. If one of these is the MRP or the batch, tap its button, then correct any wrong character in the field above. Tap again to undo.");
    for (const o of s.unnamed) {
      const item = add(box, "div", undefined, "item");
      add(item, "div", o.kind === "price" ? (o.value / 100).toFixed(2) : o.value, "value");
      add(item, "small", `Printed text as read: “${o.raw}”. ${o.votes} of ${s.versions} readings.`);
      if (o.unsigned) add(item, "small", "The ₹ sign was not read. The first digit may be the ₹ sign. Compare it with the pack.", "warn");
      for (const f of o.for) {
        const b = add(item, "button", f === "mrp" ? "This is the MRP" : "This is the batch", "alt");
        b.type = "button";
        b.dataset.for = f;
        b.setAttribute("aria-pressed", "false");
        b.onclick = () => {
          const undo = b.getAttribute("aria-pressed") === "true";
          // One value is one thing, and a field has one value.
          for (const other of o.for) if (item.querySelector(`[data-for="${other}"][aria-pressed="true"]`)) boxes[other].clear();
          boxes[f].clear();
          if (undo) return;
          boxes[f].put(o.kind === "code" && f === "mrp" ? { ...o, kind: "price", value: +o.value * 100 } : o);
          b.setAttribute("aria-pressed", "true");
        };
      }
    }
  }
  if (s.loose.length) add(out, "p", "Dates without a clear heading: " + s.loose.map((o) => show("", o.value)).join(", ") + ". The page does not guess what they mean. Mark the field as unread.", "note");
  const more = add(out, "details");
  add(more, "summary", "All text that was read");
  add(more, "pre", r.lines.map((l) => l.readings.map((q) => q.text || "–").join("  |  ")).join("\n") || "Nothing");
  const done = add(out, "button", "Record this pack");
  done.id = "record";
  done.disabled = true;
  done.onclick = () => {
    attempts.push(current);
    const marks = Object.values(current.marks), chosen = Object.keys(current.chosen).length, c = (m) => marks.filter((x) => x === m).length;
    current = null;
    out.replaceChildren();
    canvas.hidden = true;
    image = frame = null;
    $("pack").value = "";
    status(`Recorded: ${c("correct")} correct, ${c("wrong")} wrong, ${c("unread")} unread, ${c("notPrinted")} not printed.${chosen ? ` ${chosen} of the unread chosen by you.` : ""} Take the next pack, or download the results.`);
    controls();
  };
}
$("save").onclick = () => {
  const file = { version: 1, build: BUILD, session, browser: navigator.userAgent, processors: navigator.hardwareConcurrency ?? null, reader: { loadMs: engine?.loadMs ?? null, threads: engine?.threads ?? null }, attempts };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  a.download = "tarazu-label-attempts.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
window.addEventListener("beforeunload", (e) => { if (attempts.length || current) e.preventDefault(); });
controls();
// Keeps the page and the reader usable without internet. No photo goes in there.
// It starts after the reader has loaded, so the large files do not compete.
const offline = $("offline");
async function keepOffline() {
  $("again").hidden = true;
  for (let turn = 1; turn <= 3; turn++) {
    offline.textContent = "Saving for use without internet…" + (turn > 1 ? " Try " + turn + " of 3." : "");
    try {
      const r = await navigator.serviceWorker.register("sw.js");
      if (await new Promise((done) => {
        const s = r.installing ?? r.waiting ?? r.active, look = () => { if (!s || s.state === "redundant") done(false); else if (s.state === "activated") done(true); };
        s?.addEventListener("statechange", look);
        look();
      })) return void (offline.textContent = "Works without internet now.");
    } catch {}
  }
  offline.textContent = "NOT saved for use without internet. Keep the laptop connected and tap Try again. Your results stay.";
  $("again").hidden = false;
}
$("again").onclick = keepOffline;
loading.then(keepOffline);
