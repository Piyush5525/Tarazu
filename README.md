# Tarazu · Vision baseline

**Current checkpoint: V3.2, camera reading that can refuse a second barcode. Only short phone tests done.** V2 ready for teammate integration review; its physical validation is incomplete too. This is a local experiment for Piyush’s side of the new project. No billing, cloud, uploads, model training or inventory changes. The page opens in the plain V1 barcode check, where a match only means the digits agree. The separate **Product lookup (V2 test)** switch uses practice shops and a public product list that can suggest names. A person confirms every product.

V2: [architecture](docs/V2_ARCHITECTURE.md) · [how a product is identified](docs/V2_PRODUCT_IDENTIFICATION.md) · [link safety](docs/V2_MAPPING_SAFETY.md) · [product list audit](docs/V2_CATALOGUE_AUDIT.md) · [test results](docs/V2_TEST_RESULTS.md) · [phone test](docs/V2_MANUAL_TESTING.md) · [hand-off for the app](docs/HANDOFF.md)

V3: [test results](docs/V3_TEST_RESULTS.md) · [phone test](docs/V3_MANUAL_TESTING.md) · [V3.1 and V3.2](docs/V31_SECOND_BARCODE.md) · [kept versions and their addresses](docs/VERSION_LINKS.md)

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
3. **Download results before refreshing**. Results live only in that tab. Ordinary scans save no photos. [Training photos](docs/TRAINING.md) are opt-in, reviewed locally and never uploaded by the lab. Treat exported identifiers as private. Keep exports outside Git.
4. Turn off internet, reload the same URL, open the camera and repeat. Review [the phone checklist](docs/PHONE.md) before moving on.

The lab uses full camera frames, the linear formats of the old reader and the old acceptance logic, plus these rules: six scan lines must agree on a code, not two; one camera frame counts at most once; after two different codes in one attempt, nothing is selected any more. Before accepting a code it also rereads that frame turned 12 and 30 degrees each way, to look for a second one. A frame that reads nothing is tried once more at one of five angles in turn. The optional **V3 test** way of reading also evens out the light and accepts a number only if a second, different view shows it. It is a controlled baseline, not the complete old camera, shop catalogue or checkout. It cannot test cart duplication or MRP. The frame agreement test is separate from native camera performance.

[System order and test gates](docs/SYSTEMS.md) · [Agent instructions](CLAUDE.md)
