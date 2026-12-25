# V2 test results

25 December 2026, on top of commit `cef0703`, Windows 11, Node 24.19, desktop Chrome, and one physical phone: iQOO I2304, Android 16, Chrome 159.

**Status: V2 ready for teammate integration review. Physical validation is incomplete.**

| Area | Status | Evidence |
| --- | --- | --- |
| V1 tests | VERIFIED, automated | The 24 original tests pass, files unchanged |
| All automated tests | VERIFIED, automated | 75 of 75: the 24 plus 51 for V2 |
| V1 lab after the change | VERIFIED on desktop | Earlier browser checks repeated: scanning, training photos, export, two packets, offline update |
| V2 in a real browser, and offline restart | VERIFIED on desktop | `npm.cmd run check:browser`: 42 checks with made-up barcode videos, the server switched off for the offline part |
| Barcode reading on the iQOO | PARTIALLY VERIFIED | Exported camera data, three products only |
| Product lookup on the iQOO | PARTIALLY VERIFIED | Mainly reported by the owner. See "What each source proves" |
| Lookup speed on the iQOO | REPORTED, not verified | Read from the screen by the owner. No timing file was exported |
| Tedhe Medhe and Red Bull | PARTIALLY VERIFIED | Causes reproduce the fault. The original one is not proven. See [link safety](V2_MAPPING_SAFETY.md) |
| realme phone with V2 | PENDING | |
| A slower phone | PENDING | The iQOO is a fast phone |
| 30 products on two phones | PENDING | |
| Teammate's three questions | OPEN | [Hand-off](HANDOFF.md#three-questions) |
| Real two-phone sync, real ledger | DEFERRED | Simulated events only. Belongs to the app |

## Phone test on the iQOO, 25 December 2026

### Exported camera data

From the ordinary results file, 17 attempts. No answer key was typed; the numbers were compared afterwards with the known numbers of the three packets.

| Scans | Result |
| --- | --- |
| One packet | **12 of 12 correct**, three products, 151 to 221 ms until accepted |
| Two packets, 5 scans | 3 no-reads, 1 multiple-code refusal, **1 opened one product**. So 4 of 5 with no single selection |

- The file does not name the two-packet scans. They were identified by their place in the test order.
- In the refused scan the camera gate accepted one code after both had been seen. V2's rule then refuses it. The refusal itself is not in this file.
- In the scan that opened one product, the second barcode was never read. **This gap is not solved.** Such a result is only shown for review: automated tests check that scanning and "use for this scan" write nothing, and that a link is saved only by the separate confirmed step. V2 has no access to stock.

### What each source proves

| Source | Shows | Does not show |
| --- | --- | --- |
| Ordinary results file | Which digits the camera accepted, and how fast | Which product was opened. **It is not evidence that product links are correct** |
| Link history read from the phone afterwards | The links that were saved, removed and corrected, in the expected order | What each scan displayed |
| Owner's report | Every step of the [phone test](V2_MANUAL_TESTING.md) matched, including the wrong link and its correction, second shop, simulated conflict and offline use | Not independently recorded. The V2 results file was not exported |
| Automated tests | The rules, with fictional shops | Real packets, light or phones |

Twelve scans of three products cannot show an error rate.

### Lookup speed, reported by the owner

| Linked products | Median | 95% within |
| --- | --- | --- |
| 100 | 0.6 ms | 1.2 ms |
| 1,000 | 0.6 ms | 1.1 ms |
| 10,000 | 0.8 ms | 1.4 ms |

How the lab's speed test measures this: it fills a throwaway database with made-up links and does 300 lookups per size, half linked and half not. Each covers checking the number, reading the link and the item, searching the public list and deciding. Camera time, drawing the screen and the first lookup are not included.

## Lookup speed on the desktop

Camera time is not included. Each size had 1,000 lookups, half linked and half not, with the full public list loaded.

| Linked products | First lookup | Median | 95% within | Slowest seen |
| --- | --- | --- | --- | --- |
| 100 | 1.9 ms | 0.4 ms | 0.7 ms | 4.4 ms |
| 1,000 | 1.1 ms | 0.4 ms | 0.7 ms | 2.0 ms |
| 10,000 | 1.5 ms | 0.4 ms | 0.6 ms | 31.6 ms |
| 22,008 | 1.0 ms | 0.5 ms | 1.0 ms | 30.7 ms |
| 50,000 | 3.2 ms | 0.5 ms | 1.0 ms | 1.6 ms |

"Slowest seen" is the worst of two runs; the other columns are from the second run. Targets were a median under 20 ms and 95% under 50 ms. The browser's clock has 0.1 ms steps.

| Other measure | Desktop result |
| --- | --- |
| Load the public list (2.0 MB) | about 30 ms |
| Check the public list | about 25 ms |
| Page memory after loading | about 26 MB |
| Storage for 10,000 links and items | about 4 MB |
| Offline restart until camera and lookup are ready | 0.2 s |

## Three review passes

1. **Build.** Found and fixed: a product number inside an unsupported code type was accepted.
2. **Trying to break it.** Found and fixed: a list that finished loading after the scan was reported as "does not have this barcode"; a one-time choice that contradicts the list gave no notice. Added 150 rounds of random linking, removing and syncing on three simulated phones: all phones always agreed and no conflict was hidden.
3. **Final check.** Clean rebuild and all tests repeated. After the phone test, checks were added that a scan and "use for this scan" write nothing.

## Repeat it

```powershell
npm.cmd run baseline
npm.cmd run check:browser
node tools/audit-catalogue.mjs
```

The browser check needs Google Chrome.
