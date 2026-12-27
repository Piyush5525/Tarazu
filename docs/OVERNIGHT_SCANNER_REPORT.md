# Overnight scanner report, 25 December 2026

**No phone was used. Nothing here is physically passed.** Nothing was committed, pushed or deployed. Work ran from 07:06 to about 08:15, then stopped because the useful work was done.

## 1. State of each version

| Version | State | Automated evidence, laptop only | Phone evidence |
| --- | --- | --- | --- |
| V3 camera reading | **Finished to try, waiting for your phone** | Unit, browser and picture tests, see section 6 | None |
| V4 photo tools | **Tools finished, model not started** | 7 tests, run on your 78 photos | – |
| V5 label text | **Experimental** | 16 tests, one OCR trial on generated labels | None |
| V6 hand-off | **Experimental, blocked on the real app** | 10 tests with a stand-in for the app | None |

V1 and V2 keep their open phone tests. No result from this night closes them.

## 2. One camera frame counted twice

**Reproduced, and fixed in V3.** V2 itself is unchanged.

- Test videos carry a number in every frame, so it is known which frame was used.
- V2 accepted a barcode that was visible in **one single frame**: 4 of 4 attempts that contained that frame in the first run, 3 of 4 in the last run (15 frames per second).
- V3 never accepted it, at 15 or 30 frames per second, in either way of reading.
- In 480 readable scans each, V2 used a repeated frame for 153 accepted reads, the fixed build for 0. Both were right 480 times.
- Cost at 15 frames per second: middle time 176 instead of 133 ms. At 30: 147 instead of 134 ms.
- Not proven: how often this happened on your iQOO.

## 3. V2 against V3

Generated pictures through the real lab page, 152 single packets per row. "Slowest 5%" is the p95 time.

| | Right | Wrong | Missed | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| **30 frames/s** V2 | 103 | 3 | 46 | 175 ms | 606 ms |
| V3 baseline | 98 | 0 | 54 | 185 ms | 562 ms |
| V3 test mode | 108 | 0 | 44 | 270 ms | 643 ms |
| **15 frames/s** V2 | 104 | 3 | 45 | 177 ms | 539 ms |
| V3 baseline | 98 | 0 | 54 | 193 ms | 612 ms |
| V3 test mode | 110 | 0 | 42 | 280 ms | 732 ms |
| **30 frames/s, processor slowed 4×** V2 | 98 | 3 | 51 | 552 ms | 1331 ms |
| V3 baseline | 92 | 2 | 58 | 545 ms | 1282 ms |
| V3 test mode | 107 | 1 | 44 | 789 ms | 2163 ms |
| **Repeat of 30 frames/s on the final build** V2 | 101 | 4 | 47 | 161 ms | 534 ms |
| V3 baseline | 96 | 0 | 56 | 170 ms | 475 ms |
| V3 test mode | 107 | 0 | 45 | 251 ms | 562 ms |

- Every wrong read here is one situation: the packet is swapped at the very moment Start is tapped.
- The first three groups ran before one unused piece of code was removed, the last group after it.

| Two packets, 12 attempts each, same in every run | V2 | V3 baseline | V3 test mode |
| --- | --- | --- | --- |
| Both barcodes readable: one was chosen | 0 | 0 | 0 |
| One barcode hard to read: one was chosen | 8 | 8 | 8 |

| Your saved photos, replayed | V2 | V3 baseline | V3 test mode |
| --- | --- | --- | --- |
| One packet, 43: right / wrong / missed | 12 / 0 / 31 | 12 / 0 / 31 | 16 / 0 / 27 |
| Two packets, 35: one was chosen | 15 | 14 | 14 |

The new mode was chosen with the help of these photos, so the photo table is not independent proof. More detail: [V3 test results](V3_TEST_RESULTS.md).

## 4. What got worse, and what did not work

- **V3 test mode is slower:** about 65 ms on easy packets, about 210 ms with a slowed processor. Slowed, 6 of 107 right results came later than 2 seconds.
- **V3 baseline misses more than V2:** 54 instead of 46. In 6 of these 8 the packet was swapped at the tap, and V3 refuses.
- **The gain is mostly shadow:** 11 of 12 instead of 1 of 12. Small barcodes 10 instead of 8. Glare got worse, 9 instead of 11.
- **Good packets are sometimes refused** because the reader sees a second number that is not there: 5 to 8 of 152 in V3.
- **Two packets with one unreadable barcode are not solved.**
- **An invented number got through once** in the build with only the frame fix. V3 has two additional rules against this. In 3,483 damaged single pictures, 3 invented numbers still passed the picture checks, against 12 before.
- **Ideas without benefit:** red channel, sharpening, enlarging, noise removal, another black/white threshold, half-size first, centre only.
- **Light, zoom, focus and larger picture** are built in where a phone offers them. Their benefit is unknown.

## 5. Detector, OCR, integration

- **Barcode-finding model: not justified by the evidence so far.** Of 43 one-packet photos, perfect cut-outs would have added 2. 24 stayed unreadable even when cut out. The photos cover only 4 independent groups. See the [photo plan](V4_DATA_PLAN.md).
- **Real OCR ran once, only on the laptop:** the English reader built into Windows, offline, on 72 generated labels. MRP: 20 right, 40 asked with the right option shown, 12 not found, 0 wrong. Dotted print was almost never read. No Hindi OCR, no real label, nothing on the phone. The V5 page has no OCR. See [experiments](EXPERIMENTS.md).
- **V6 used a stand-in, not the teammate's app.** 50 in, five in the cart, one out, four sold once, 46 left after a restart.

## 6. Commands, counts and failures

| Command | Final result |
| --- | --- |
| `npm.cmd run baseline` | 128 pass, 0 fail, 0 skipped. 82 of them are for V1 and V2 plus the V3 frame fix |
| `npm.cmd run check:frames` | 20 pass |
| `node tools/check-v3-frames.mjs --mode difficult` | first 19 pass, 1 fail; alone 20 pass |
| `node tools/check-v3-frames.mjs --old-browser` | 20 pass |
| same command on the kept V2 | 3 fail, as they must, then it stops at checks V2 cannot have |
| `npm.cmd run check:browser` | 42 pass; 42 with the V3 test mode |
| Earlier V1 browser checks, private script | 37 pass; 6 repeated with the V3 test mode |
| Unit tests inside the kept V3 copy | 95 pass, without the V4–V6 tests |

Failures and repeats:

1. **Background check failed in three runs.** The camera already stops in the background, as in V2. My additional code was useless and was removed; the check now expects the stop. "Nothing is recorded" was true before and after.
2. **Single-frame check failed once in V3 test mode.** None of the 8 attempts contained the frame, so it proved nothing. Nothing was accepted. Three browsers were running at once. It was repeated once, alone. On a busy computer it can fail again.
3. **Two frame checks failed after I changed a status text, and one V2 check because item names reached V2's results file.** The lab was corrected, not the checks.
4. **One V1 check** compared the exact field list of the results file. It now compares the first 12 fields; V3 adds others after them.
5. **The first picture generator** left thin gaps between bars and produced unrealistic numbers. It was corrected before the final set was run.
6. **V5 and V6 tests found mistakes in my first versions,** for example batch number B342 read as 8342. Batch numbers now always ask.

Not done: launching V1 and V2 as servers, because your rule asks for a separate request. Memory use was not measured.

## 7. Files, copies, processes

- **Changed:** CLAUDE.md, README.md, package.json, docs/PHONE.md, docs/SYSTEMS.md, docs/V2_MANUAL_TESTING.md, backend/scanner/core.js, frontend/scanner/index.html, frontend/scanner/lab.js, frontend/scanner/sw.js, frontend/scanner/product-panel.js, tools/build.mjs, tools/serve.mjs.
- **New:** backend/scanner/frame.js, backend/scanner/contrast.js, backend/scanner/camera.js, five test files (`v3` to `v6`), tools/check-v3-frames.mjs, tools/bench-scan.mjs, tools/dataset.mjs, tools/start-version.mjs, experiments/, and in docs: V3_TEST_RESULTS, V3_MANUAL_TESTING, V4_DATA_PLAN, VERSION_LINKS and this report.
- **Git:** branch main at `5d9db6a`, same as origin/main. All of the above is uncommitted.

| Kept in `E:\Tarazu-versions` | Port | Checked tonight |
| --- | --- | --- |
| V1, commit `cef0703` | 4181 | files match; server not started |
| V2, commit `5d9db6a` | 4173 | files match; server not started |
| V3, snapshot | 4183 | files match; started, right version shown, page loaded, stopped |
| V5, snapshot | 4185 | files match; started, right version shown, page loaded, stopped |
| V3-safety-baseline | none | V2 with only the frame fix, for comparison |

V4 is a command and V6 is tests, so they have no address. Full snapshot hashes: [kept versions](VERSION_LINKS.md). Raw results are in `E:\Tarazu-private` (v3-compare-safety, v3-bench, v4-report.json, v4-locator-study.txt, v5-ocr-trial). No server or test browser of mine is left running. The Android link program (`adb`) has been running since 02:49, before this work, and was left alone.

## 8. Phone test, 10 to 15 minutes

You need the laptop, the iQOO, its USB cable, the Red Bull can, the Tedhe Medhe packet and one more packet with a barcode.

1. Connect the unlocked phone by USB. If it asks **Allow USB debugging?**, tap **Allow**.
2. In Antigravity open **Terminal → New Terminal** and run these two lines, one at a time. Leave the terminal open.

   ```powershell
   cd "E:\Project 2\Tarazu"
   node tools/start-version.mjs V3
   ```

   Expected: a line with `http://127.0.0.1:4183/` that ends with `phone link set for 1 phone(s)`. If it says `no phone connected`, press Ctrl+C, plug the cable in again and repeat the second line.
3. In Chrome on the phone open `http://127.0.0.1:4183/`. Expected: **Barcode check · V3** and **Local cache ready**. Tap **Open camera** and allow it.
4. For every scan: hold the packet still, about 20 cm away, tap **Start 2-second attempt**, wait for the result. Never repeat a scan because it failed.
5. **Easy, 12 scans.** Condition **Normal**. Type the printed digits, then scan twice with **Way of reading: Baseline** and twice with **V3 test**: the can (`90162602`), Tedhe Medhe (`8909081007224`), the third packet (its own digits). Expected: the printed digits and **match**.
6. **Slanted can, 6 scans.** Digits `90162602`, Condition **Curved**, about 30 cm away, slanted, a little in shadow. 3 × Baseline, 3 × V3 test, held the same way. Expected: V3 test misses less.
7. **Shadow, 6 scans.** Digits `8909081007224`, Condition **Low light**, a shadow across half the barcode. 3 × V3 test, 3 × Baseline. Expected: V3 test misses less.
8. **Two packets, 10 scans.** Empty the digits field, Condition **Two packets**, both barcodes towards the camera. 5 × Baseline, 5 × V3 test. Good: **No accepted code**. Write down how often digits of one packet appear.
9. **Product lookup, 1 scan.** Tick **Product lookup (V2 test)**, wait for **Public list: 22008 products**. Condition **Normal**, V3 test, scan the can. Expected: **Suggestion only, not confirmed** and Red Bull Energy Drink. Do not save a link.
10. **Before reloading or closing the page** tap **Download results**. Expected: `tarazu-attempts.json` in the phone's Downloads. This is the only file needed.
11. Leave the phone connected and tell me "V3 test done", whether V3 felt slower, and the two counts from step 8. Afterwards press Ctrl+C in the terminal.

If digits appear that are **not** on the packet, stop and take a photo of the screen.

## 9. Later: the full test, not started

30 products × 2 phones × 6 attempts = **360 attempts for each way of reading**, 720 for Baseline and V3 test together, about 3 hours.

- Choose 30 products first and write down their digits. None that was used while building V3, so no Red Bull and no Tedhe Medhe.
- Alternate the two ways of reading, in the same place and light. Odd products start with Baseline, even products with V3 test.
- Never repeat or leave out an attempt because of its result.
- Tap **Download results** after every 5 products, before reloading. Each attempt has its own id, so one that is in two files is counted once.
- The short test, the laptop runs and earlier phone tests do not count.

## Decisions for you

1. After the phone test: keep the V3 test mode, or keep only V3 baseline?
2. May V3 be committed? Nothing is committed until you say so.
3. The three questions in [HANDOFF.md](HANDOFF.md) are still open for your teammate.
