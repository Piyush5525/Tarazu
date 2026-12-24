import { strToU8, zipSync } from "fflate";

// Store already compressed PNGs without re-compressing them on the phone.
export const maxPhotos = 10,
  maxBytes = 20 * 1024 * 1024;

export async function trainingZip(session, records) {
  if (!records.length || records.length > maxPhotos)
    throw Error("Invalid batch size");
  const files = {},
    samples = [];
  let bytes = 0;
  for (const { trial, image, state } of records) {
    if (
      !Number.isSafeInteger(trial.attempt) ||
      trial.attempt < 1 ||
      !trial.frames ||
      !image?.size ||
      image.type !== "image/png" ||
      (bytes += image.size) > maxBytes
    )
      throw Error("Invalid training frame");
    const file = "frames/" + String(trial.attempt).padStart(4, "0") + ".png";
    if (files[file]) throw Error("Duplicate attempt");
    files[file] = new Uint8Array(await image.arrayBuffer());
    samples.push({
      ...trial,
      file,
      frameIndex: trial.frames,
      frameState: state,
      selection: trial.digits === null ? "last-processed" : "accepted",
      labelSource:
        trial.expected === null
          ? "unlabelled"
          : trial.expected === "NONE"
            ? "scene-control"
            : "manually-entered",
      reviewRequired: true,
    });
  }
  files["manifest.json"] = strToU8(
    JSON.stringify(
      {
        version: 1,
        build: "V1-baseline",
        purpose: "barcode-training-only",
        session,
        samples,
      },
      null,
      2,
    ),
  );
  return new Blob([zipSync(files, { level: 0 })], { type: "application/zip" });
}

export function trainingPanel(onChange) {
  const el = (id) => document.getElementById(id);
  const toggle = el("training"),
    note = el("photoNote"),
    preview = el("photoPreview");
  const session = crypto.randomUUID();
  let records = [],
    bytes = 0,
    pending = null,
    busy = false,
    revision = 0;
  toggle.checked = false;
  const full = () => records.length >= maxPhotos || bytes >= maxBytes;
  function render() {
    el("batch").hidden = !toggle.checked;
    el("review").hidden = !pending;
    el("photos").textContent =
      records.length +
      " kept / " +
      maxPhotos +
      " • " +
      (bytes / 1048576).toFixed(1) +
      " / 20 MiB";
    onChange();
  }
  function discard() {
    if (pending) URL.revokeObjectURL(preview.src);
    preview.removeAttribute("src");
    pending = null;
    render();
  }
  function reset() {
    revision++;
    busy = false;
    records = [];
    bytes = 0;
    note.textContent = "";
    discard();
  }
  toggle.onchange = () => {
    if (
      !toggle.checked &&
      (records.length || pending) &&
      !window.confirm(
        "Remove all training photos from this tab? Downloaded files are not affected.",
      )
    ) {
      toggle.checked = true;
      return;
    }
    reset();
  };
  window.addEventListener("pagehide", () => {
    toggle.checked = false;
    reset();
  });
  el("clearPhotos").onclick = () => {
    if (
      window.confirm(
        "Clear this batch from memory? Downloaded files are not affected.",
      )
    )
      reset();
  };
  el("discard").onclick = () => {
    note.textContent = "Photo discarded. The scan result is unchanged.";
    discard();
  };
  el("keep").onclick = () => {
    if (!pending) return;
    records.push(pending);
    bytes += pending.image.size;
    note.textContent = full()
      ? "Batch full. Download, check and clear it."
      : "Kept in this tab only.";
    discard();
  };
  el("exportPhotos").onclick = async () => {
    if (!records.length || busy || pending) return;
    const id = revision;
    busy = true;
    render();
    try {
      const zip = await trainingZip(session, records);
      if (id !== revision) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(zip);
      a.download =
        "tarazu-training-" +
        session +
        "-" +
        records.at(-1).trial.attempt +
        ".zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      note.textContent =
        "Check the ZIP in Downloads before clearing. Downloads are separate copies.";
    } catch {
      note.textContent = "Export failed. Photos remain in this tab. Try again.";
    } finally {
      if (id === revision) {
        busy = false;
        render();
      }
    }
  };
  return {
    blocked: () => busy || !!pending || (toggle.checked && full()),
    controls(active) {
      toggle.disabled = active || busy;
      el("exportPhotos").disabled =
        active || busy || !!pending || !records.length;
      el("clearPhotos").disabled =
        active || busy || (!records.length && !pending);
    },
    capture(canvas, trial, state) {
      if (!toggle.checked) return;
      if (!trial.frames) {
        note.textContent = "No frame available. Retry.";
        return;
      }
      const id = revision;
      busy = true;
      note.textContent = "Preparing one training photo…";
      const receive = (image) => {
        if (id !== revision) return;
        busy = false;
        if (!image?.size || image.type !== "image/png") {
          note.textContent = "Frame could not be saved. Scan result preserved.";
        } else if (image.size + bytes > maxBytes) {
          note.textContent =
            "Photo not kept: 20 MiB limit. Download and clear the batch, then retry.";
        } else {
          pending = { trial, image, state };
          preview.src = URL.createObjectURL(image);
          note.textContent =
            "Check the whole photo before keeping. No people or private details.";
          el("photoLabel").textContent =
            "#" +
            trial.attempt +
            " · " +
            trial.scene +
            " · " +
            trial.result +
            " · Expected: " +
            (trial.expected ?? "unknown") +
            " · Read: " +
            (trial.digits ?? "none");
        }
        render();
      };
      // Snapshot the same canvas the decoder saw, not the live camera after the scan.
      try {
        canvas.toBlob(receive, "image/png");
      } catch {
        receive(null);
      }
    },
    init: render,
  };
}
