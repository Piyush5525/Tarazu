import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import {
  FrameGate,
  MODES,
  SecondBarcode,
  UPRIGHT,
  confirmed,
  otherViews,
  failedAt,
  readScan,
  options,
  tiltOptions,
  compare,
  assess,
} from "../../backend/scanner/core.js";
import { trainingPanel } from "./training.js";
import { frameClock, takeNewFrame } from "../../backend/scanner/frame.js";
import { evenLight } from "../../backend/scanner/contrast.js";
import { otherStripes, stripes, upright } from "../../backend/scanner/stripes.js";
import {
  SIZES,
  cameraFacts,
  cameraTools,
  keepFocusing,
  setLight,
  setZoom,
} from "../../backend/scanner/camera.js";
export const BUILD = "V3.3-lab-1";
const el = (id) => document.getElementById(id);
const video = document.querySelector("video"),
  canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const tilted = document
  .createElement("canvas")
  .getContext("2d", { willReadFrequently: true });
const pixelsOf = (context) =>
  context.getImageData(0, 0, context.canvas.width, context.canvas.height);
async function read(pixels, settings = options) {
  const found = await readBarcodes(pixels, settings);
  return found
    .filter((r) => r.isValid)
    .map((r) => {
      const p = r.position,
        four = [p.topLeft, p.topRight, p.bottomRight, p.bottomLeft],
        middle = (k) => four.reduce((sum, c) => sum + c[k], 0) / 4;
      return { text: r.text, format: String(r.format), at: { x: middle("x"), y: middle("y") } };
    });
}
/** Read the frame already in `canvas` again, as another view (see MODES). */
function readView({ degrees, even }, upright, settings) {
  const pixels = degrees ? turned(degrees) : upright;
  if (!even) return read(pixels, settings);
  const { data, width, height } = pixels;
  return read(
    new ImageData(evenLight(data, width, height), width, height),
    settings,
  );
}
function turned(degrees) {
  const w = canvas.width,
    h = canvas.height;
  tilted.canvas.width = w; // also resets the transform
  tilted.canvas.height = h;
  tilted.fillStyle = "gray";
  tilted.fillRect(0, 0, w, h);
  tilted.translate(w / 2, h / 2);
  tilted.rotate((degrees * Math.PI) / 180);
  tilted.drawImage(canvas, -w / 2, -h / 2);
  return pixelsOf(tilted);
}
const status = (msg) => {
  el("status").textContent = msg;
};
let stream = null,
  opening = false,
  epoch = 0,
  active = false,
  ready = false,
  clock = null, // tells camera frames apart
  lastFrame = -Infinity, // no attempt may use a frame an earlier one used
  readyMs = null,
  cameraMs = null;
const session = crypto.randomUUID();
const trials = [];
const training = trainingPanel(controls);
training.init();
// V2 product lookup: off by default, loaded only when switched on. It is given
// what the camera read, never the digits typed as the answer key.
let product = null;
el("lookup").checked = false;
el("lookup").onchange = async () => {
  el("lookup").disabled = true;
  try {
    product ??= (await import("./product.js")).productPanel(el("product"));
    product.show(el("lookup").checked);
  } catch {
    el("lookup").checked = false;
    status("Product lookup could not load. The barcode check still works.");
  }
  el("lookup").disabled = active;
};
function controls() {
  el("go").disabled = !stream || active || training.blocked();
  training.controls(active);
  el("open").disabled = !!stream || opening || !ready;
  el("stop").disabled = !stream && !opening;
  for (const id of ["expected", "scene", "lookup", "mode"])
    el(id).disabled = active;
  el("size").disabled = active || opening;
  el("camera").disabled = active || opening;
  const tools = stream ? cameraTools(stream.getVideoTracks()[0]) : {};
  el("light").disabled = !tools.light || active;
  el("zoom").disabled = !tools.zoom || active;
  if (!stream) el("light").checked = el("zoom").checked = false;
}
function stop() {
  product?.cancel();
  epoch++;
  active = false;
  opening = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  clock?.close();
  clock = null;
  controls();
  status("Camera stopped. Incomplete attempts are excluded.");
}
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      el("cache").textContent = "Local cache ready";
    })
    .catch(() => {
      el("cache").textContent = "Offline restart unavailable";
    });
} else el("cache").textContent = "No offline restart support";
try {
  const res = await fetch("./reader.wasm");
  if (!res.ok) throw Error("Missing reader");
  await prepareZXingModule({
    overrides: { wasmBinary: await res.arrayBuffer() },
    fireImmediately: true,
  });
  const works = frameClock(video);
  works?.close();
  if (works) {
    ready = true;
    readyMs = Math.round(performance.now());
    controls();
    status("Ready. Allow access to the rear camera.");
  } else
    status("This browser cannot tell camera frames apart. Update Chrome.");
} catch {
  status("Reader unavailable. Run the baseline build and reload online.");
}
el("open").onclick = async () => {
  const id = ++epoch,
    asked = performance.now();
  opening = true;
  controls();
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        ...(el("camera").value
          ? { deviceId: { exact: el("camera").value } }
          : { facingMode: { ideal: "environment" } }),
        width: { ideal: SIZES[el("size").value].width },
        height: { ideal: SIZES[el("size").value].height },
      },
    });
    if (epoch !== id) {
      media.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = media;
    video.srcObject = media;
    await video.play();
    if (epoch !== id) return;
    clock = frameClock(video);
    lastFrame = -Infinity;
    cameraMs = Math.round(performance.now() - asked);
    stream.getVideoTracks()[0].onended = () => {
      if (epoch === id) stop();
    };
    opening = false;
    controls();
    status("Hold one code in view. Tap Start when ready.");
    await keepFocusing(stream.getVideoTracks()[0]);
    await listCameras(id);
  } catch (e) {
    if (epoch === id) {
      stop();
      status(
        "Camera unavailable: " +
          e.name +
          ". Check permission and use localhost or HTTPS.",
      );
    }
  }
};
el("stop").onclick = stop;
document.addEventListener("visibilitychange", () => {
  if (document.hidden && (stream || opening)) stop();
});
window.addEventListener("pagehide", stop);
/** Phones often have several rear cameras. Names are known after permission. */
async function listCameras(id) {
  const all = await navigator.mediaDevices.enumerateDevices();
  if (epoch !== id) return;
  const rear = all.filter(
    (d) => d.kind === "videoinput" && !/front|user/i.test(d.label),
  );
  const chosen = el("camera").value;
  el("camera").replaceChildren(
    new Option("Chosen by the phone", ""),
    ...rear.map((d, i) => new Option(d.label || "Camera " + (i + 1), d.deviceId)),
  );
  el("camera").value = rear.some((d) => d.deviceId === chosen) ? chosen : "";
}
for (const id of ["size", "camera"])
  el(id).onchange = () => {
    if (!stream) return;
    stop();
    status("Camera setting changed. Tap Open camera.");
  };
for (const [id, change] of [
  ["light", setLight],
  ["zoom", setZoom],
])
  el(id).onchange = async () => {
    const on = el(id).checked,
      track = stream?.getVideoTracks()[0];
    if (!track || !(await change(track, on))) {
      el(id).checked = false;
      status("This camera refused that setting.");
    }
  };
async function deviceFacts() {
  const more = await navigator.userAgentData
    ?.getHighEntropyValues?.(["model", "platformVersion"])
    .catch(() => null);
  return {
    browser: navigator.userAgent,
    model: more?.model || null,
    platformVersion: more?.platformVersion || null,
    processors: navigator.hardwareConcurrency ?? null,
    memoryGB: navigator.deviceMemory ?? null,
    frameIdentity: typeof VideoFrame === "function" ? "timestamp" : "shown-frame-count",
    readyMs,
  };
}
el("save").onclick = async () => {
  const file = {
    version: 1,
    build: BUILD,
    session,
    device: await deviceFacts(),
    trials,
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
  );
  a.download = "tarazu-attempts.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
el("go").onclick = async () => {
  if (active || !stream || training.blocked()) return;
  const scene = el("scene").value;
  const expected = ["No barcode", "Two packets"].includes(scene)
    ? "NONE"
    : el("expected").value.replace(/[ -]/g, "");
  if (
    expected &&
    expected !== "NONE" &&
    (!/^(?:\d{8}|\d{12,14})$/.test(expected) ||
      !readScan({ text: expected, format: "" })?.checked)
  ) {
    status(
      "Check the printed EAN, UPC-A or GTIN digits. Leave blank for UPC-E or shop labels.",
    );
    return;
  }
  const gate = new FrameGate(),
    id = ++epoch,
    mode = el("mode").value,
    { search, check, confirm, guard, patient } = MODES[mode],
    watch = new SecondBarcode(patient),
    facts = cameraFacts(stream.getVideoTracks()[0]);
  stream.getVideoTracks()[0].onended = () => {
    if (id === epoch) stop();
  };
  const start = performance.now(),
    deadline = start + 2000;
  const stats = {},
    seen = [],
    frameTimes = [];
  product?.begin();
  let frames = 0,
    frameState = null,
    lastClock = -1,
    repeatsRefused = 0,
    unconfirmed = 0,
    turn = 0,
    second = null,
    say = "vote",
    candidate = null,
    decision = "none",
    ms = null,
    light = null;
  const timing = { firstFrameMs: null, firstCodeMs: null, readMs: 0, searchMs: 0, checkMs: 0, guardMs: 0 };
  const since = (t) => performance.now() - t;
  active = true;
  controls();
  status("Reading…");
  try {
    while (performance.now() < deadline && id === epoch) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (id !== epoch || performance.now() >= deadline) return finish();
      if (video.readyState < 2) continue;
      const time = video.currentTime;
      const frame = takeNewFrame(video, lastFrame, () => {
        const w = video.videoWidth,
          h = video.videoHeight;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.drawImage(video, 0, 0, w, h);
      }, clock);
      if (frame === null) {
        // V2 would have decoded this same picture again as a new frame.
        if (time !== lastClock) repeatsRefused++;
        lastClock = time;
        continue;
      }
      lastFrame = frame;
      lastClock = time;
      frameTimes.push(clock.gap ? frame : Math.round(frame / 1000));
      timing.firstFrameMs ??= Math.round(since(start));
      const pixels = pixelsOf(ctx);
      let t = performance.now();
      const reads = await read(pixels);
      if (id !== epoch) return;
      timing.readMs += since(t);
      say = "vote";
      let foundBy = UPRIGHT,
        vote = true;
      if (!reads.length) {
        // Stay on the view that works, otherwise try the next one.
        t = performance.now();
        foundBy = search[turn % search.length];
        reads.push(...(await readView(foundBy, pixels, options)));
        if (id !== epoch) return;
        timing.searchMs += since(t);
        if (!reads.length) turn++;
      }
      if (reads.length) timing.firstCodeMs ??= Math.round(since(start));
      else light = brightness(pixels);
      if (guard && reads.length) {
        t = performance.now();
        const at = upright(reads[0].at, foundBy.degrees, canvas.width, canvas.height);
        const place = otherStripes(stripes(pixels), at)[0];
        second = place ?? second;
        say = watch.see(!!place);
        timing.guardMs += since(t);
      }
      const now = performance.now();
      if (now <= deadline && gate.willAccept(reads, now, frame)) {
        t = performance.now();
        const others = [];
        for (const view of confirm ? otherViews(check, foundBy) : check) {
          others.push(...(await readView(view, pixels, tiltOptions)));
          if (id !== epoch) return;
        }
        if (confirm) vote = confirmed(reads, others);
        if (!vote) unconfirmed++;
        reads.push(...others);
        timing.checkMs += since(t);
      }
      frames++;
      const state = assess(reads);
      seen.push(...reads);
      frameState = state;
      stats[state] = (stats[state] || 0) + 1;
      if (now > deadline) break;
      const result = gate.push(reads, now, frame, vote && say === "vote");
      if (result.read) {
        candidate = result.read;
        decision = "accepted";
        ms = Math.round(performance.now() - start);
        break;
      }
      if (gate.several) {
        // Waiting longer could only hide the other packet again.
        decision = "multiple";
        break;
      }
      if (say === "refuse") {
        // It looks like a barcode but was not read. Better no packet than the wrong one.
        decision = "second barcode";
        break;
      }
    }
    finish();
  } catch (e) {
    if (id === epoch) {
      active = false;
      controls();
      status("Attempt interrupted: " + e.name + ". No result recorded. Retry.");
    }
  }
  function finish() {
    if (id !== epoch || !active) return;
    // Time ran out while waiting for clean pictures.
    if (decision === "none" && watch.times) decision = "second barcode";
    const result = compare(expected, candidate);
    const digits = candidate?.code ?? null;
    trials.push({
      attempt: trials.length + 1,
      scene,
      expected: expected || null,
      digits,
      gtin14: candidate?.gtin14 ?? null,
      result,
      ms,
      frames,
      stats,
      width: canvas.width,
      height: canvas.height,
      elapsedMs: Math.round(performance.now() - start),
      // Each camera frame used, in ms after the first. All must differ.
      frameTimesMs: frameTimes.map((t) => t - frameTimes[0]),
      repeatsRefused,
      unconfirmed,
      attemptId: session + "-" + (trials.length + 1),
      build: BUILD,
      mode,
      decision,
      // Where the second barcode seemed to be, for looking at false refusals.
      second: second && Object.fromEntries(Object.entries(second).map(([k, v]) => [k, Math.round(v * 100) / 100])),
      secondTimes: watch.times,
      failedAt: failedAt({ digits, decision, frames, stats }),
      timing: Object.fromEntries(
        Object.entries(timing).map(([k, v]) => [k, v === null ? null : Math.round(v)]),
      ),
      cameraMs,
      camera: facts,
      brightness: digits ? null : light,
      lookup: null,
    });
    const trial = trials.at(-1);
    status(
      (digits || "No accepted code") +
        " · " +
        result +
        (ms === null ? "" : " · " + ms + " ms") +
        advice(decision, digits, light),
    );
    el("count").textContent = trials.length + " attempts";
    el("last").textContent =
      frames +
      " frames • " +
      Object.entries(stats)
        .map(([k, v]) => k + ": " + v)
        .join(", ");
    el("save").disabled = false;
    training.capture(canvas, trials.at(-1), frameState);
    active = false;
    controls();
    product
      ?.finished({ code: candidate?.code ?? null, seen })
      .then((entry) => {
        if (!entry) return;
        trial.lookup = {
          status: entry.status,
          lookupMs: entry.lookupMs,
          productOpened: entry.opened ?? null,
        };
        trial.timing.shownMs = Math.round(performance.now() - start);
      });
  }
};
/** Average light of the picture, 0 to 255, from every 97th pixel. */
function brightness({ data }) {
  let sum = 0,
    n = 0;
  for (let i = 0; i < data.length; i += 4 * 97, n++)
    sum += (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  return Math.round(sum / n);
}
/** Only darkness is measured. Everything else is general advice. */
function advice(decision, digits, light) {
  if (digits) return "";
  if (decision === "multiple") return ". Two barcodes seen. Show one packet.";
  if (decision === "second barcode")
    return ". A second barcode seems to be in view. Show one packet.";
  if (light !== null && light < 45) return ". It is dark here. Use more light.";
  return ". Show the whole barcode, flat and without reflections.";
}
