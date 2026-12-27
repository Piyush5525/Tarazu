import { build } from "esbuild";
import { mkdir, copyFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { writeBarcode, prepareZXingModule } from "zxing-wasm/writer";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
await mkdir(".lab", { recursive: true });
// The ledger module imports the shop projection. Only its isolated
// format checker and cleaner belong in a read-only experiment.
const subset = {
  name: "validation-only",
  setup(builder) {
    builder.onLoad({ filter: /ledger[\\/]barcode\.ts$/ }, ({ path }) => {
      const s = readFileSync(path, "utf8");
      const cut = s.slice(
        s.indexOf("export const BARCODE_RE"),
        s.indexOf("\n}", s.indexOf("export function cleanBarcode")) + 2,
      );
      if (
        !cut.startsWith("export const BARCODE_RE") ||
        !cut.includes("export function cleanBarcode")
      )
        throw Error("Barcode adapter source changed");
      return { contents: cut, loader: "ts" };
    });
  },
};
const reader = require.resolve("zxing-wasm/reader/zxing_reader.wasm");
await copyFile(reader, ".lab/reader.wasm");
for (const f of ["index.html", "sw.js"])
  await copyFile("frontend/scanner/" + f, ".lab/" + f);
await build({
  entryPoints: ["frontend/scanner/lab.js"],
  bundle: true,
  plugins: [subset],
  platform: "browser",
  format: "esm",
  outfile: ".lab/lab.js",
  external: ["./product.js"],
});
// The V2 lookup panel is its own file, loaded only when it is switched on.
await build({
  entryPoints: ["frontend/scanner/product-panel.js"],
  bundle: true,
  plugins: [subset],
  platform: "browser",
  format: "esm",
  outfile: ".lab/product.js",
});
await build({
  entryPoints: ["backend/products/engine.js"],
  bundle: true,
  plugins: [subset],
  platform: "node",
  format: "esm",
  outfile: ".lab/v2.mjs",
});
const c3 = ".reference/Tarazu_ML/System_C/C3_Product_Catalogue/extracted/";
await copyFile(c3 + "india_catalogue.json", ".lab/catalogue.json");
await copyFile(c3 + "LICENSE_AND_SOURCE.txt", ".lab/catalogue-licence.txt");
await build({
  entryPoints: ["backend/scanner/core.js"],
  bundle: true,
  plugins: [subset],
  platform: "node",
  format: "esm",
  outfile: ".lab/core.mjs",
});
for (const f of ["frame", "contrast", "camera", "stripes"])
  await copyFile(`backend/scanner/${f}.js`, `.lab/${f}.mjs`);
const wasmBinary = readFileSync(
  require.resolve("zxing-wasm/writer/zxing_writer.wasm"),
);
await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
const sample = await writeBarcode("4006381333931", {
  format: "EAN13",
  scale: 4,
  withQuietZones: true,
});
if (!sample.image) throw Error(sample.error);
await writeFile(
  ".lab/sample.png",
  Buffer.from(await sample.image.arrayBuffer()),
);
console.log("Local test files ready.");
