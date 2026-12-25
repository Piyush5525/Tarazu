import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { dirname } from "node:path";

// Byte-pinned, read-only import into an ignored folder. Do not clone the entire app.
const repo = "Piyush5525/Tarazu-Hackathon";
const revision = "489cf0ac469e857fe3bae6ebb7c185592659e861";
const sources = {
  "shared/core/shop/gtin.ts":
    "38590c4cd30e7ab3d1e7eb8b2d265eb1f00fbda1d96e221744993af728af8274",
  "shared/core/shop/scan-read.ts":
    "488cad83a97456ecbb3232aa6f943897dd2ebf9a94ce662041168a8bcf03b29b",
  "shared/core/shop/gs1.ts":
    "35af61596e13f5e5676c313026c0f89809fcb6ecf290a76d87a4bf3a4fd85db7",
  "shared/core/ledger/barcode.ts":
    "6fd61d461e999eea5fd021ca324a6d9bb442384233fdda9000ec424a028feeaa",
  // V2: name comparison, and the public product list (ODbL) with its notice.
  "shared/core/shop/name-check.ts":
    "eca7c1c0e0129b67f8d760d23485665ed8b20e09b6fd326530d9d2fa87e082f5",
  "Tarazu_ML/System_C/C3_Product_Catalogue/extracted/india_catalogue.json":
    "6afa64a0710f6573465b6328f8e1f94d67ee8d299afb9d38a05348c14f6f8771",
  "Tarazu_ML/System_C/C3_Product_Catalogue/extracted/LICENSE_AND_SOURCE.txt":
    "eec353d6afc6d8bee4f940bb2609bb71189294a386ec1868466219e27a18490f",
};
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
for (const [path, expected] of Object.entries(sources)) {
  const target = ".reference/" + path;
  const previous = await readFile(target).catch((e) => {
    if (e.code !== "ENOENT") throw e;
  });
  if (previous) {
    if (digest(previous) !== expected)
      throw Error(
        "Changed local reference: " +
          path +
          ". Preserve it outside .reference and try again.",
      );
    console.log("Verified cached", path);
    continue;
  }
  let bytes;
  if (process.env.TARAZU_SOURCE) {
    bytes = execFileSync("git", [
      "-C",
      process.env.TARAZU_SOURCE,
      "show",
      revision + ":" + path,
    ]);
  } else {
    const response = await fetch(
      "https://raw.githubusercontent.com/" + repo + "/" + revision + "/" + path,
      { signal: AbortSignal.timeout(30000) },
    );
    if (!response.ok)
      throw Error(
        "Read failed: " +
          path +
          " HTTP " +
          response.status +
          ". See README for TARAZU_SOURCE.",
      );
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (digest(bytes) !== expected)
    throw Error("Unexpected contents for " + path + ". Stopped before build.");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes, { flag: "wx" });
  console.log("Fetched and checked", path);
}
