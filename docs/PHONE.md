# V1 • physical camera check

## Connect without deploying

Open http://127.0.0.1:4173/ in Chrome on the laptop running npm start. Allow camera access, or test with an Android phone using Android platform tools and USB (below). Do not open the files directly or use an ordinary HTTP LAN address for camera testing.

On a trusted development computer with USB debugging already enabled, connect the phone, allow the device connection and use another terminal:

```powershell
adb devices
adb reverse tcp:4173 tcp:4173
```

Open http://127.0.0.1:4173/ on the phone in Chrome. Wait for “Local cache ready”. For the offline check, download any current results first. Unplug USB, disable Wi-Fi and mobile data and reopen the same address. Check camera permission again. After testing, reconnect, remove the mapping with `adb reverse --remove tcp:4173` and turn off USB debugging if you enabled it for this exercise. No need to install Android Studio or train models to test with a laptop webcam.

## First 10 attempts

Leave Training photos off for baseline timing. For the separate optional data collection pass see [Training photos](TRAINING.md).

Read the printed digits independently. Use EAN-13, EAN-8, UPC-A or GTIN-14 without dropping zeros. For UPC-E or a custom shop code leave expected digits blank and review manually. A single attempt lasts up to two seconds after tapping Start, plus time for an in-progress decode to finish. The expected answer never drives acceptance.

| Attempts | Scene | Expected |
| --- | --- | --- |
| 1–3 | Tedhe Medhe, one presentation at a time | Printed digits on that packet |
| 4–6 | Red Bull, one presentation at a time | Printed digits on that can |
| 7–8 | Two packets fully visible, select Two packets | No single selection. A read means the decoder may have seen only one. |
| 9 | Blank surface, select No barcode | No selection |
| 10 | Normal packet after offline reload | Printed digits |

Export attempts 1–9 before reloading and export attempt 10 separately. Stop must release the camera. Deny permission once and verify a useful error. Keep footage private. The JSON contains digit strings, counts and timings, no photos. Log phone and browser version separately.

## Baseline before optimization

Repeat with at least 30 products on two phones. For each product, do three separate presentations in normal light and three under a named difficult condition (360 total). Include glossy wrappers, small labels and bottles. Do not retry until success and discard misses. The goal is to expose failures.

- match: accepted GTIN agrees with printed digits after normalization. No catalogue lookup has occurred.
- wrong-digits or unexpected: stop and preserve the context. Inspect the correct digits, code type and other visible codes. This is a diagnostic result, never a sale.
- no-read: check the frame counts. No decode means no valid reader output. Validation rejected means the parser discarded the read. Candidate without acceptance suggests insufficient frame agreement. Multiple means competing candidate codes.
- unscored or review: inspect manually. Blank expected digits never count as a correct match.

Report matching scored positive attempts divided by all scored positives, no-read count, wrong reads, negative controls, timeouts and median/p95 of successful trials. Include the cold start separately. A deliberate new attempt resets the gate. A single attempt stops at the first accepted read, so it cannot test the full continuous cart workflow.

**Stop after V1.** Review the evidence before choosing any changes to speed, recognition or product lookup.
