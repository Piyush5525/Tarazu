// Runs the kept copy of Tara (T1) or the shop reports (A1), each on its own port.
// Separate from start-version.mjs, which is only for the scanner versions V1 to V6.
//   node tools/start-labs.mjs T1            verify, then serve Tara
//   node tools/start-labs.mjs A1            verify, then serve the reports
//   node tools/start-labs.mjs T1 A1         both
//   node tools/start-labs.mjs T1.1 A1.1   the versions of 27 December 2026
//   node tools/start-labs.mjs T1.2          Tara of 28 December 2026
//   node tools/start-labs.mjs --check T1 A1 verify only, no server
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";

// Both labs are one program with two first screens, so they share one source hash.
const FIRST = "aa1e8ebd095c48c01b8305936a6bf39c81318e29e80706f0ab6ea820b9567358", SECOND = "a06de660113b98ada82b1e9d25a09124b366eda0511c66ec1998016f026d0c9c";
const LABS = {
  T1: { snapshot: FIRST, port: 4191, folder: ".labs/t1", microphone: "(self)" },
  A1: { snapshot: FIRST, port: 4192, folder: ".labs/a1", microphone: "()" },
  "T1.1": { snapshot: SECOND, port: 4193, folder: ".labs/t1", microphone: "(self)" },
  "A1.1": { snapshot: SECOND, port: 4194, folder: ".labs/a1", microphone: "()" },
  "T1.2": { snapshot: "a6bc567736ec8ecd18aef92ebff462e87a73b9785a19db55b51aa8559f4172a4", port: 4201, folder: ".labs/t1", microphone: "(self)" },
};
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".txt": "text/plain; charset=utf-8", ".css": "text/css" };
const home = process.env.TARAZU_VERSIONS ?? "E:/Tarazu-versions";
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** The kept source and the built files must be exactly the recorded ones. */
function check(name) {
  const { snapshot } = LABS[name], dir = join(home, name), record = JSON.parse(readFileSync(join(dir, "version.json"), "utf8"));
  if (record.version !== name || record.snapshot !== snapshot) throw Error(dir + " is not the recorded " + name);
  const list = [...record.paths].sort().map((p) => p + " " + sha256(readFileSync(join(dir, "source", p))));
  if (sha256(list.join("\n")) !== snapshot) throw Error(name + " source files changed since they were kept");
  const lab = join(dir, "source", LABS[name].folder);
  const built = Object.fromEntries(readdirSync(lab).sort().map((f) => [f, sha256(readFileSync(join(lab, f)))]));
  if (JSON.stringify(built) !== JSON.stringify(record.built)) throw Error(name + " built files changed since they were kept");
  console.log(`${name}: ${list.length} source files match snapshot ${snapshot.slice(0, 12)}`);
}
function linkPhone(port) {
  const adb = join(process.env.LOCALAPPDATA ?? "", "Android/Sdk/platform-tools/adb.exe");
  if (!existsSync(adb)) return "adb not found";
  try {
    const list = execFileSync(adb, ["devices"]).toString();
    const ready = [...list.matchAll(/^(\S+)\tdevice\r?$/gm)].map((m) => m[1]);
    if (!ready.length) return /unauthorized/.test(list) ? "phone not authorized: tap Allow on it" : "no phone connected";
    for (const id of ready) execFileSync(adb, ["-s", id, "reverse", "tcp:" + port, "tcp:" + port]);
    return "phone link set for " + ready.length + " phone(s)";
  } catch (e) {
    return "phone link failed: " + e.message.split("\n")[0];
  }
}
function serve(name) {
  const { snapshot, port, folder, microphone } = LABS[name], lab = join(home, name, "source", folder), known = new Set(readdirSync(lab));
  createServer((req, res) => {
    const file = req.url.split("?")[0].slice(1) || "index.html";
    if (req.method === "GET" && file === "__version")
      return res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify({ version: name, commit: null, snapshot }));
    if (req.method !== "GET" || !known.has(file) || !TYPES[extname(file)]) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": TYPES[extname(file)], "Cache-Control": "no-cache", "Permissions-Policy": `camera=(), microphone=${microphone}` }).end(readFileSync(join(lab, file)));
  })
    .on("error", (e) => {
      console.error(name + " did not start: " + (e.code === "EADDRINUSE" ? "port " + port + " is in use by another program" : e.message));
      process.exitCode = 1;
    })
    .listen(port, "127.0.0.1", () => console.log(`${name}  http://127.0.0.1:${port}/  uncommitted snapshot ${snapshot.slice(0, 12)}  ${linkPhone(port)}`));
}

const names = process.argv.slice(2).filter((a) => a !== "--check");
if (!names.length || names.some((n) => !Object.hasOwn(LABS, n))) throw Error("Name one or more of " + Object.keys(LABS).join(", "));
names.forEach(check);
if (!process.argv.includes("--check")) names.forEach(serve);
