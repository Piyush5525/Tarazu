// Runs one kept version of the lab from its exact commit, on its own port.
// Copies live outside the repository; the working checkout is never touched.
//   node tools/start-version.mjs V2              verify, then serve V2
//   node tools/start-version.mjs --prepare V2    build and verify, no server
//   node tools/start-version.mjs --snapshot V3   keep uncommitted work as V3
// A snapshot is used until its version has a commit. It is recorded in
// docs/VERSION_LINKS.md by the hash printed here.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Keep in step with docs/VERSION_LINKS.md. A port is never given to another version.
const VERSIONS = {
  V1: { commit: "cef070390b2b7834a277843e3f7e3b5d6902a0f7", port: 4181 },
  V2: { commit: "5d9db6a89cd94776212dae0de07555bd21ffc8da", port: 4173 },
  // Kept snapshots: the builds tested on the phones. `without` leaves out later experiments.
  V3: { snapshot: "053921ff9dcf38ac5de552b35358828da3c1121f547912f48fc0c82b02132dc2", port: 4183, without: /^(experiments\/|test\/v[456]|tools\/dataset)/ },
  // V3 with a third way of reading that refuses a second barcode it cannot read.
  "V3.1": { snapshot: "1ca8c1e199e0f16da54e04a9a9ca44c79d90d8ad9c184583c767a9d88825fecc", port: 4187, without: /^(experiments\/|insight\/|test\/(v[456]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  // V3.1 with a second look before it refuses.
  "V3.2": { snapshot: "ef6f9ac5b341ed95412eb12b161872450f0fecc3f6f9dd64764dcde29b410a1c", port: 4188, without: /^(experiments\/|insight\/|test\/(v[456]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  // Reads like V3, refuses like V3.2.
  "V3.3": { snapshot: "40f0ff418882462c689a98aa1632d8d7e6597fa0ebc6032fe71505595aa16606", port: 4189, without: /^(experiments\/|insight\/|test\/(v[456]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  // V4 is a command-line tool and V6 is tests: nothing to open in a browser.
  V5: { snapshot: "464b02978c14be8ea7a0127a467b7fea0793b31d29333956b7d2b05f0021b4b2", port: 4185, folder: "experiments/v5-label" },
  // Reads a label photo on the device. Its models and engine are not in Git, so
  // `then` builds it and every built file is checked too. Threads need `isolated`.
  "V5.1": { snapshot: "2620b2611f3cf7c587860519e9ccbec7a36b083e055d4be7b9ad7acbca9df2c4", port: 4190, folder: ".labs/v51", then: "node tools/build-v51.mjs", isolated: true, without: /^(insight\/|experiments\/v6|test\/(v[46]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  "V5.2": { snapshot: "2b63e82fd9a3e4ff543c059aeafaa4c0c9a83f177d37ab5ce14856e3c1b448a9", port: 4195, folder: ".labs/label-reader", then: "node tools/build-label-reader.mjs", isolated: true, without: /^(insight\/|experiments\/v6|test\/(v[46]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  "V5.3": { snapshot: "12f93dd21f4c71fe5d7fba391c73672287126182d64c01205de79b42ef4dc82e", port: 4196, folder: ".labs/label-reader", then: "node tools/build-label-reader.mjs", isolated: true, without: /^(insight\/|experiments\/v6|test\/(v[46]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  "V5.4": { snapshot: "17e01d326ce990cf6a97a881308ab3fa5c43730e823ad0c0048a24768f12378a", port: 4197, folder: ".labs/label-reader", then: "node tools/build-label-reader.mjs", isolated: true, without: /^(insight\/|experiments\/v6|test\/(v[46]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  // The folders are now backend/ and frontend/, so what is left out has new names.
  "V5.5": { snapshot: "091627ec3912098ad895ab9d339aee4e5b321c0df8d7f1ee1d4a340b720add3d", port: 4198, folder: ".labs/label-reader", then: "node tools/build-label-reader.mjs", isolated: true, without: /^(backend\/(shop|forecast|tara|training|handoff)\/|frontend\/shop\/|test\/(v[46]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  "V5.6": { snapshot: "7ff8ebd90dd533fe8e08d8eeea00ae0a96f561ac00d8ed0d856c2b3852daceab", port: 4199, folder: ".labs/label-reader", then: "node tools/build-label-reader.mjs", isolated: true, without: /^(backend\/(shop|forecast|tara|training|handoff)\/|frontend\/shop\/|test\/(v[46]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
  "V5.7": { snapshot: "0d4b5cc177feeabc5712da319721ff0b94def965d108bae263adf9f1bac3f0af", port: 4200, folder: ".labs/label-reader", then: "node tools/build-label-reader.mjs", isolated: true, without: /^(backend\/(shop|forecast|tara|training|handoff)\/|frontend\/shop\/|test\/(v[46]|a1|t1|insight)|tools\/(dataset|build-labs|check-labs|check-adapter|score-tara|start-labs)|docs\/[AT]1_)/ },
};
// These hold the snapshot's own hash or change for every version.
const NOT_IN_SNAPSHOT = ["tools/start-version.mjs", "docs/VERSION_LINKS.md"];
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const home = process.env.TARAZU_VERSIONS ?? "E:/Tarazu-versions";
const git = (...a) => execFileSync("git", ["-C", repo, "-c", "core.autocrlf=false", ...a], { maxBuffer: 1 << 28 });
const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const files = (dir) => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, sha256(join(dir, f))]));

/** Every tracked file must be byte for byte the one in the commit. */
function checkSource(dir, commit) {
  const tree = git("ls-tree", "-r", "-z", commit).toString().split("\0").filter(Boolean);
  for (const line of tree) {
    const [, blob, path] = line.match(/^\d+ blob ([0-9a-f]+)\t(.*)$/);
    const bytes = readFileSync(join(dir, path));
    const got = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
    if (got !== blob) throw Error(path + " differs from commit " + commit);
  }
  return tree.length;
}
/** Path and hash of every kept source file, as one hash. */
function snapshotHash(dir, paths) {
  const list = [...paths].sort().map((p) => p + " " + sha256(join(dir, p)));
  return createHash("sha256").update(list.join("\n")).digest("hex");
}
function snapshot(name) {
  const dir = join(home, name), source = join(dir, "source");
  if (VERSIONS[name].commit) throw Error(name + " has a commit");
  if (existsSync(dir)) renameSync(dir, dir + "-older-" + Date.now()); // kept, never deleted
  const paths = execFileSync("git", ["-C", repo, "ls-files", "-z", "--cached", "--others", "--exclude-standard"]).toString().split("\0").filter((p) => p && existsSync(join(repo, p)) && !NOT_IN_SNAPSHOT.includes(p) && !VERSIONS[name].without?.test(p));
  for (const p of paths) {
    mkdirSync(dirname(join(source, p)), { recursive: true });
    cpSync(join(repo, p), join(source, p));
  }
  build(source);
  if (VERSIONS[name].then) execFileSync(VERSIONS[name].then, { cwd: source, shell: true, stdio: "inherit" });
  const base = git("rev-parse", "HEAD").toString().trim(), hash = snapshotHash(source, paths);
  writeFileSync(join(dir, "version.json"), JSON.stringify({ version: name, snapshot: hash, base, paths, built: files(join(source, ".lab")), ...(VERSIONS[name].then && { page: files(join(source, VERSIONS[name].folder)) }) }, null, 2));
  console.log(name + " snapshot " + hash + " on top of " + base);
}
function check(name) {
  const { commit, snapshot: wanted } = VERSIONS[name], dir = join(home, name);
  const record = JSON.parse(readFileSync(join(dir, "version.json"), "utf8"));
  if (record.version !== name || record.commit !== commit || record.snapshot !== wanted) throw Error(dir + " is not the recorded " + name);
  if (wanted && snapshotHash(join(dir, "source"), record.paths) !== wanted) throw Error(name + " source files changed since they were kept");
  const count = commit ? checkSource(join(dir, "source"), commit) : record.paths.length;
  if (JSON.stringify(files(join(dir, "source/.lab"))) !== JSON.stringify(record.built))
    throw Error(name + " build files changed since they were kept");
  if (VERSIONS[name].then && JSON.stringify(files(join(dir, "source", VERSIONS[name].folder))) !== JSON.stringify(record.page))
    throw Error(name + " page files changed since they were kept");
  return count;
}
function build(source) {
  // Already downloaded references save a download; setup checks their hashes.
  if (existsSync(join(repo, ".reference"))) cpSync(join(repo, ".reference"), join(source, ".reference"), { recursive: true });
  const run = (command) => execFileSync(command, { cwd: source, shell: true, stdio: "inherit" });
  run("npm ci --no-audit --no-fund --loglevel=error");
  run("node tools/setup.mjs");
  run("node tools/build.mjs");
}
function prepare(name) {
  const { commit } = VERSIONS[name], dir = join(home, name);
  if (existsSync(dir)) return;
  if (!commit) throw Error(name + " has no kept snapshot");
  const work = join(home, name + "-unfinished-" + Date.now()), source = join(work, "source");
  mkdirSync(source, { recursive: true });
  writeFileSync(join(work, "source.tar"), git("archive", "--format=tar", commit));
  execFileSync("tar", ["-xf", "../source.tar"], { cwd: source });
  checkSource(source, commit);
  build(source);
  writeFileSync(join(work, "version.json"), JSON.stringify({ version: name, commit, built: files(join(source, ".lab")) }, null, 2));
  renameSync(work, dir);
}
function reversePhone(port) {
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
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".txt": "text/plain; charset=utf-8", ".mjs": "text/javascript", ".onnx": "application/octet-stream" };
function serve(name) {
  const { commit, snapshot: kept, port, folder = ".lab", isolated } = VERSIONS[name], lab = join(home, name, "source", folder), known = new Set(readdirSync(lab));
  createServer((req, res) => {
    const file = req.url.split("?")[0].slice(1) || "index.html";
    if (req.method === "GET" && file === "__version")
      return res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify({ version: name, commit: commit ?? null, snapshot: kept ?? null }));
    if (req.method !== "GET" || !known.has(file) || !TYPES[extname(file)]) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": TYPES[extname(file)], "Cache-Control": "no-cache", "Permissions-Policy": "camera=(self), microphone=()", ...(isolated && { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" }) }).end(readFileSync(join(lab, file)));
  })
    .on("error", (e) => {
      console.error(name + " did not start: " + (e.code === "EADDRINUSE" ? "port " + port + " is in use by another program" : e.message));
      process.exitCode = 1;
    })
    .listen(port, "127.0.0.1", () => console.log(`${name}  http://127.0.0.1:${port}/  ${commit ? "commit " + commit.slice(0, 7) : "uncommitted snapshot " + kept.slice(0, 12)}  ${reversePhone(port)}`));
}
const names = process.argv.slice(2).filter((a) => !a.startsWith("--")), only = process.argv.includes("--prepare");
if (!names.length || names.some((n) => !VERSIONS[n])) throw Error("Name one or more kept versions: " + Object.keys(VERSIONS).join(", "));
const keep = process.argv.includes("--snapshot");
if (keep) names.forEach(snapshot);
else
  for (const name of names) {
    prepare(name);
    const v = VERSIONS[name];
    console.log(name + ": " + check(name) + " source files match " + (v.commit ? "commit " + v.commit : "snapshot " + v.snapshot));
  }
if (!only && !keep) names.forEach(serve);
