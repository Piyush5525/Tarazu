# Prompt to continue Tarazu

Open a clone of this repository in your IDE, start your coding assistant there, and paste everything below the line.

---

You are continuing Tarazu, a phone app for small Indian shops. This repository holds Piyush's side: barcode scanner, product lookup, label reader, the shop assistant Tara, and shop reports. It is all tested on made-up shops and is not connected to a real app, ledger or database. My job is to continue from here and connect it to the app.

**Read first:** README.md, docs/T1_A1_TEAMMATE_HANDOFF.md, docs/HANDOFF.md, docs/T1_TARA_IMPLEMENTATION.md, docs/T1_QUESTION_AND_VOICE_RESULTS.md, docs/EXPERIMENTS.md. CLAUDE.md holds Piyush's working rules. Its "stops at V1 manual review" describes the first checkpoint, which is finished. Its safety rules still apply.

**Set up and check, before changing anything**

1. Use Node 22 or 24. On Windows run `npm.cmd ci`, then `npm.cmd run baseline`. On Mac or Linux use `npm`. Expect 265 tests passed, 0 failed.
2. Run `node tools/check-adapter.mjs backend/shop/example-adapter.mjs`. Expect 101 passed, 0 failed.
3. Report the real numbers. If something fails, find the cause. Never weaken a test or skip a checksum.

**Where things stand**

- Scanner (V1 to V3.3): works in short phone tests. Tuning is paused at V3.2. The large 30-product test has not been done.
- Label reader (V5.7) reads MRP, dates and batch from a photo on the phone. On its last phone test it read 4 of 4 fields in 6.9 seconds, on a pack it already knew. No new product has been tested since V5.3, so accuracy is not proven. A person must confirm every value.
- Tara (T1.2) answers typed questions in English, Hindi and Hinglish; Bengali is hardly tested. She can only read, never change records. On the phone, T1.1 got 4 of Piyush's 23 questions right. T1.2 fixes those kinds of mistakes and passes the laptop tests. Piyush also typed questions into T1.2 on a phone, but those results have not been reviewed, so do not claim a score.
- Reports and order suggestions (A1.1): checked on the laptop only, on made-up shops. The estimates were trained on simulated sales.
- Voice: never tested with a real voice.

**What is not in the repository**

- `E:\Tarazu-versions`, the kept copies of old versions. `start-version.mjs` and `start-labs.mjs` need it, so they will not work for me. I do not need them.
- The estimate model `model-final.json` (35 KB). Without it everything works except estimates and order suggestions. Set `TARAZU_MODEL` to its path if Piyush gives it to me.
- The label reader's model and engine files (45 MB). `tools/build-label-reader.mjs` names their sources and exact hashes. Set `TARAZU_V51_PARTS` to their folder.

**What to do next, one step at a time. Show me the result and wait for my yes after each step.**

1. Ask me where the app's code is, then read it. Tell me how it stores sales, returns, stock, dues and roles, and what is missing compared with `backend/shop/contract.d.ts`. Change nothing yet.
2. Ask me the open decisions: the three questions at the end of docs/HANDOFF.md and the four in docs/T1_A1_TEAMMATE_HANDOFF.md. Do not answer them for me.
3. Write the read-only `ShopReadAdapter` for the app and make `tools/check-adapter.mjs` pass on an empty test ledger with the fictional shop, never on a real shop. All 101 checks must pass.
4. Put Tara and the reports into the app through that adapter. Owner and helper rights must hold, and Tara must stay read-only.
5. Connect the scanner's hand-off to the cart and stock entry as docs/HANDOFF.md describes. A person confirms every product before anything is saved.
6. Only then plan a phone test with new products and new questions.

**Rules**

- Unknown stays unknown, never 0. Keep best-before and expiry apart. Never guess a price, date, product or customer.
- Never commit shop records, customer names, photos, recordings, exports, model files, passwords or keys. Do not upload shop data anywhere.
- Do not deploy, train, or use a paid service without my yes.
- Work on your own branch and do not push to `main` without my yes.
- Say plainly what was tested and what was not. A laptop test is not a phone test, and passing known questions does not prove accuracy on new ones.

Start with "Set up and check", then step 1.
