// Which camera frame is this? The answer comes from the browser's own record
// of the frame. video.currentTime also moves while the same picture stays on,
// so it cannot tell. No delay and no comparing of pictures is involved.
/**
 * null when this browser cannot tell frames apart at all.
 * Best: the frame's own capture timestamp. Older browsers only number the
 * frames they show, and that number can be one behind the picture. There one
 * frame is skipped between two votes (gap 1), so they cannot be the same.
 */
export function frameClock(video) {
  if (typeof VideoFrame === "function")
    return { kind: "timestamp", gap: 0, idOf: timeOf, close() {} };
  if (typeof video.requestVideoFrameCallback !== "function") return null;
  let shown = -Infinity,
    handle;
  const note = (now, { presentedFrames }) => {
    shown = presentedFrames;
    handle = video.requestVideoFrameCallback(note);
  };
  handle = video.requestVideoFrameCallback(note);
  return {
    kind: "shown-frame-count",
    gap: 1,
    idOf: () => shown,
    close: () => video.cancelVideoFrameCallback(handle),
  };
}
function timeOf(video) {
  const frame = new VideoFrame(video);
  try {
    return frame.timestamp;
  } finally {
    frame.close();
  }
}
/**
 * Runs draw() for a frame newer than `last` and returns that frame's id, or
 * null when there is none yet. The camera may move on while drawing. Then the
 * picture's origin is uncertain, so it is drawn again or skipped.
 */
export function takeNewFrame(video, last, draw, { idOf, gap = 0 }) {
  let id = idOf(video);
  for (let tries = 0; tries < 3; tries++) {
    if (!(id > last + gap)) return null;
    draw();
    const after = idOf(video);
    if (after === id) return id;
    id = after;
  }
  return null;
}
