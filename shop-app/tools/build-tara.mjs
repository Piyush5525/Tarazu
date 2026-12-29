/* Puts Piyush's Tara, reports, scanner and barcode rules into the app:  node tools/build-tara.mjs
   Run it again after backend/ changes. It needs the repository around this folder, with `npm ci` and `npm run baseline` done once.
   TARAZU_MODEL=<model-final.json> adds the estimates. Without it Tara and the reports say that there are none. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const at = p => fileURLToPath(new URL('../' + p, import.meta.url)), { build } = createRequire(at('../package.json'))('esbuild'), model = process.env.TARAZU_MODEL;
if (model && !existsSync(model)) throw Error('No file at TARAZU_MODEL: ' + model);
const same = { bundle: true, platform: 'browser', target: 'es2022', charset: 'utf8', logLevel: 'error', define: { HAS_MODEL: String(!!model) } };
// the same cut as Tarazu/tools/build.mjs: only the label pattern and cleaner of the old ledger file
const subset = { name: 'validation-only', setup(b) { b.onLoad({ filter: /ledger[\\/]barcode\.ts$/ }, ({ path }) => { const s = readFileSync(path, 'utf8'), cut = s.slice(s.indexOf('export const BARCODE_RE'), s.indexOf('\n}', s.indexOf('export function cleanBarcode')) + 2); if (!cut.startsWith('export const BARCODE_RE') || !cut.includes('export function cleanBarcode')) throw Error('Barcode source changed'); return { contents: cut, loader: 'ts' }; }); } };
mkdirSync(at('frontend/scanner'), { recursive: true }); mkdirSync(at('frontend/tara'), { recursive: true });
await Promise.all([
  build({ ...same, entryPoints: [at('tools/scan-engine.mjs')], outfile: at('frontend/scanner/engine.js'), format: 'esm', plugins: [subset], nodePaths: [at('../node_modules')] }),
  build({ ...same, entryPoints: [at('tools/tara-brain.mjs')], outfile: at('frontend/tara/brain.js'), format: 'iife' }),
  build({ ...same, entryPoints: [at('tools/scanner-rules.mjs')], outfile: at('frontend/ledger/scanner-rules.js'), format: 'esm', plugins: [subset] })
]);
// the reader and the public list, from the same pinned files as the lab (npm run baseline checks and builds them)
copyFileSync(at('../.lab/reader.wasm'), at('frontend/scanner/reader.wasm')); copyFileSync(at('../.lab/catalogue.json'), at('frontend/scanner/catalogue.json'));
writeFileSync(at('frontend/scanner/licences.txt'), readFileSync(at('../.lab/catalogue-licence.txt'), 'utf8').trim() + '\n\nreader.wasm is zxing-wasm (MIT licence, https://github.com/Sec-ant/zxing-wasm), made from zxing-cpp (Apache License 2.0, https://github.com/zxing-cpp/zxing-cpp).\n');
if (model) copyFileSync(model, at('frontend/tara/model.json')); else rmSync(at('frontend/tara/model.json'), { force: true });
console.log('built frontend/tara/brain.js, frontend/scanner/ and frontend/ledger/scanner-rules.js' + (model ? '' : ', without estimates'));
