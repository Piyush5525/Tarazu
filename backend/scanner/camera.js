// What this camera can do. Many phones and all laptops lack some of it, so
// nothing is offered or changed unless the camera itself reports it.
export const SIZES = {
  standard: { width: 1280, height: 720 },
  high: { width: 1920, height: 1080 },
};
export function cameraTools(track) {
  const can = track.getCapabilities?.() ?? {};
  return {
    light: can.torch === true,
    zoom: can.zoom?.max >= 2 && can.zoom.min <= 1,
    focus: !!can.focusMode?.includes("continuous"),
  };
}
/** true when the camera accepted the setting. A refusal changes nothing. */
async function set(track, setting) {
  try {
    await track.applyConstraints({ advanced: [setting] });
    return true;
  } catch {
    return false;
  }
}
export const setLight = (track, on) => set(track, { torch: on });
export const setZoom = (track, on) => set(track, { zoom: on ? 2 : 1 });
/** Most phones already refocus by themselves. Ask only where one does not. */
export const keepFocusing = async (track) =>
  cameraTools(track).focus &&
  track.getSettings().focusMode !== "continuous" &&
  set(track, { focusMode: "continuous" });
/** What was really used, for the results file. */
export function cameraFacts(track) {
  const s = track.getSettings?.() ?? {};
  return Object.fromEntries(
    ["width", "height", "frameRate", "facingMode", "focusMode", "zoom", "torch"]
      .filter((k) => s[k] !== undefined)
      .map((k) => [k, s[k]])
      .concat([["name", track.label]]),
  );
}
