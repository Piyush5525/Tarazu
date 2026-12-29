# Scanner lab and reports lab

This is the working manual for the parts under `backend/` and `frontend/`. For the project as a whole, see the [main page](../README.md); for the app, see [shop-app](../shop-app/README.md).

**Continuing this project? Start with [the prompt to continue](CONTINUE_PROMPT.md).**

**Current checkpoint: scanner V3.2, label reader V5.7, Tara T1.2, reports A1.1. Only short phone tests done.** V2 ready for teammate integration review; its physical validation is incomplete too. This is a local experiment for Piyush’s side of the new project. No billing, cloud, uploads, model training or inventory changes. The page opens in the plain V1 barcode check, where a match only means the digits agree. The separate **Product lookup (V2 test)** switch uses practice shops and a public product list that can suggest names. A person confirms every product.

V2: [architecture](V2_ARCHITECTURE.md) · [how a product is identified](V2_PRODUCT_IDENTIFICATION.md) · [link safety](V2_MAPPING_SAFETY.md) · [product list audit](V2_CATALOGUE_AUDIT.md) · [test results](V2_TEST_RESULTS.md) · [phone test](V2_MANUAL_TESTING.md) · [hand-off for the app](HANDOFF.md)

V3: [test results](V3_TEST_RESULTS.md) · [phone test](V3_MANUAL_TESTING.md) · [V3.1 and V3.2](V31_SECOND_BARCODE.md) · [kept versions and their addresses](VERSION_LINKS.md)

Prepared, not part of the scanner: [V4 photo tools](V4_DATA_PLAN.md) · [V5 label text and V6 hand-off experiments](EXPERIMENTS.md)

## Folders

| Folder | What is in it |
| --- | --- |
| [backend/](../backend/) | All logic, no screens. There is no server or database yet; it runs in the browser and in the tests |
| backend/scanner | Reads barcodes from camera frames |
| backend/products | Finds the product for a barcode (V2) |
| backend/labels | Reads and sorts label text: MRP, dates, batch (V5) |
| backend/shop, forecast, tara | Shop figures and reports, estimates, Tara's answers |
| backend/training | Training scripts for the estimates |
| backend/handoff | Hand-off trial with a practice ledger (V6) |
| [frontend/](../frontend/) | The test pages: scanner, label-reader, label-text, shop |
| [test/](../test/) | Automatic tests |
| [tools/](../tools/) | Build, check and start scripts |
| [docs/]() | Notes, results and phone tests |

Kept versions live outside this folder and still use the folder names of their time (`src`, `insight`, `experiments`).

## Open in a fresh IDE

Clone **[Piyush5525/Tarazu](https://github.com/Piyush5525/Tarazu)** and open its root in Antigravity. If you already have a clone, check `git status` and `git remote -v` before a fast-forward pull. Don't clone inside an existing clone. Use Node.js 22 or 24 LTS, npm and Git. On Windows run these one line at a time in the integrated terminal.

```powershell
node --version
npm.cmd ci
npm.cmd run baseline
npm.cmd start
```

On macOS/Linux use npm instead of npm.cmd. Wait for the tests to pass before starting the server. Open **http://127.0.0.1:4183/** in an external Chrome window. Stop the server with Ctrl+C. No Python, GPU, Colab, paid service, API key or extension is needed.

## What gets reused

The old project is read-only: [Piyush5525/Tarazu-Hackathon at 489cf0ac](https://github.com/Piyush5525/Tarazu-Hackathon/tree/489cf0ac469e857fe3bae6ebb7c185592659e861). We use the same ZXing-WASM reader version 3.1.9 and seven files from that revision.

| Reference path | Why it is needed |
| --- | --- |
| shared/core/shop/gtin.ts | Preserve zeros and check retail digits |
| shared/core/shop/scan-read.ts | Validate candidates, compare frames and block repeats |
| shared/core/shop/gs1.ts | Parser required by the existing validator |
| shared/core/ledger/barcode.ts | Only the label pattern and cleaner are included in the build |
| shared/core/shop/name-check.ts | V2: compare a shop's item name with the public list |
| …/C3_Product_Catalogue/extracted/india_catalogue.json | V2: public product list, ODbL, from Open Food Facts |
| …/C3_Product_Catalogue/extracted/LICENSE_AND_SOURCE.txt | V2: its licence notice, shown in the lab |

After installing packages, `npm run baseline` fetches exactly these seven files into .reference, checks SHA-256, builds a local lab under .lab and runs the tests. Both folders are ignored. Do not publish generated bundles or the previous sources without checking reuse rights. The reference repo grants no general licence. No deploy is configured.

If raw GitHub is unavailable and you have a separate, authorized Git clone of the old project with this commit, set `$env:TARAZU_SOURCE = 'D:\\path\\to\\Tarazu-Hackathon'` to its actual directory in PowerShell. Run the same baseline command. The script reads Git objects using git show, without changing that checkout. Do not bypass a digest failure. With cached files you can rebuild and retest using `npm test`.

## Test one real packet

1. Wait for **Local cache ready**. Open the camera and allow access. Type the retail digits printed below the bars as the answer key. They are used only for checking the result, never sent to the reader.
2. Place one packet fully in view. Select the condition and start a two-second attempt. Hold steady. Compare the displayed digits. Remove the packet fully before trying again.
3. **Download results before refreshing**. Results live only in that tab. Ordinary scans save no photos. [Training photos](TRAINING.md) are opt-in, reviewed locally and never uploaded by the lab. Treat exported identifiers as private. Keep exports outside Git.
4. Turn off internet, reload the same URL, open the camera and repeat. Review [the phone checklist](PHONE.md) before moving on.

The lab uses full camera frames, the linear formats of the old reader and the old acceptance logic, plus these rules: six scan lines must agree on a code, not two; one camera frame counts at most once; after two different codes in one attempt, nothing is selected any more. Before accepting a code it also rereads that frame turned 12 and 30 degrees each way, to look for a second one. A frame that reads nothing is tried once more at one of five angles in turn. The optional **V3 test** way of reading also evens out the light and accepts a number only if a second, different view shows it. It is a controlled baseline, not the complete old camera, shop catalogue or checkout. It cannot test cart duplication or MRP. The frame agreement test is separate from native camera performance.

[System order and test gates](SYSTEMS.md) · [Tara and shop reports](T1_A1_MORNING_REPORT.md) · [Agent instructions](../CLAUDE.md)
