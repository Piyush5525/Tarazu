# Handover: Tarazu shop app

Written on 29 December 2026 for the person who continues this work.

**Where it stands:** the shop app is connected to the scanner, the shop book, Tara and the reports. It passes its laptop tests. The phone test is not finished, so nothing here is proven in a real shop yet.

## Start here

1. Check out the branch `shop-app-integration`. `main` does not have the shop app.
2. Follow **Start** in [../README.md](../README.md).
3. Read the decisions below before changing the shop book.
4. Continue with [PHONE_TEST_PLAN.md](PHONE_TEST_PLAN.md).

## What is done

- **Shop book.** An append-only list of entries in the browser. A mistake is corrected with a new entry, never by changing an old one.
- **Scanner.** The app uses the scanner from this repository. Nothing is added or saved without a Yes. If the camera is slow or fails, the screen says so and offers **Try again**.
- **Tara and the reports.** They read the shop book and cannot change it. `tools/app-tara.mjs` adds what the app needed; `backend/` in the repository is not changed.

## Decisions already made

| Subject | Decision |
|---|---|
| Barcode links | Every link event is kept. Only the owner replaces or removes a confirmed link |
| Products | Each flavour and size is its own product |
| Returns | Counted on the day the goods came back |
| Cost | A sale carries the cost of the batch that was sold |
| Day | Ends at midnight, India time |
| Delivery days, carton size | Entered on the product's own screen |
| Helpers may | Sell, take returns, record repayments, add or correct stock, edit products |
| Only the owner may | Cancel a bill, enter old dues by hand, mark missing days, see cost and profit |

## What was tested

**On a laptop only,** with a drawn barcode as the camera. All of these passed on a clean copy of the branch:

| Check | Passed |
|---|---|
| Repository baseline | 265 |
| Shop book, screens and Tara | 41 |
| Whole app in a browser | 42 |
| Scanner screens in a browser | 36 |
| Shop book against the shop contract | 101 |
| "Hello Tara" service, with its models in place | 7 |

Tara was also asked four sets of 24 new questions, written and marked by the same person who fixed her. She was fixed after each of the first three sets:

| Set | Right | Wrong answer given as a fact |
|---|---|---|
| 1 | 15 | 3 |
| 2 | 19 | 2 |
| 3 | 21 | 2 |
| 4 | 24 | 0 |

The last set does not prove that she will be right on a shopkeeper's own questions.

**On a phone** (realme 14 Pro lite, Chrome): the camera opens and products can be saved. No part of the phone test has been completed and marked.

## What is left

1. **Phone test, shop day and Tara** (Parts 5 to 8 of the plan), on one day. Whoever works on Tara must not see the 24 questions before the test.
2. **Phone test, scanner** (Parts 3 and 4): 60 scans and 20 two-packet scans, with 15 products that the scanner was not built with.
3. **Known faults:**
   - Reports shows ₹0 under "Before" for days before the first record. It should say unknown.
   - Tara does not know "साबुन" for a product named Bath Soap.
   - For an unknown customer she asks whether it is a product.
   - Some Hindi spellings of customer names make her ask instead of finding the customer.
   - The shop book cannot record the shop paying money back to a customer.
4. **Not built or not connected:** real login, a backup outside the shop computer, removing one sale that two phones saved, the label reader. Phones share the shop book through `npm start` (see [../README.md](../README.md)); this was tested on a laptop only. The app is not stored for offline use; it needs the server running.

## Files that are not in Git

This repository is public, so models, recordings and shop files stay out. Ask for these privately:

| Files | Where they go | Needed for |
|---|---|---|
| `embedding_model.onnx`, `melspectrogram.onnx`, `speech_encoder.onnx`, `wake.json` | `frontend/ear/` and `Tarazu_ML/System_B/B4_Wake_Word/model/` | "Hello Tara" by voice |
| `ort.wasm.min.js`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` | `frontend/ear/` | "Hello Tara" in the browser |
| 6 `.wav` clips, computer-made | `backend/tests/sound/` | `npm run test:wake` |
| `example-grocery-with-sizes.xlsx` | `tests/` | Trying the Excel upload by hand |
| `model-final.json`, the estimate file | Any folder; set `TARAZU_MODEL` to its path, then build again | Order suggestions. The previous laptop did not have it |

The wake-word models have licence questions. See "Before selling the app" in [../README-wake-word.md](../README-wake-word.md).

## Rules to keep

- Unknown stays unknown, never 0. Never guess a price, date, product or customer.
- Best-before and expiry stay apart.
- Never commit shop records, customer names, photos, recordings, models or passwords.
- Never weaken a test. A laptop test is not a phone test.
- Open the app only at `http://localhost:8080`. The shop book belongs to that address in that browser; clearing browser data deletes it there. `npm start` keeps a copy in `data/`; never delete that folder.
