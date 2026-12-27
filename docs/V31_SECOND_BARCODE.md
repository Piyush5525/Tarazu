# V3.1: refusing a second barcode that cannot be read

**Short phone tests done: V3.1 on the iQOO, V3.2 on the realme.** Baseline and V3 test are unchanged. V3.1 adds a third way of reading.

## The fault

With two packets in view, the reader often reads only one of the two barcodes. The lab then chose that packet. In the iQOO test of 27 December 2026 this happened in 1 of 5 scans with Baseline and 2 of 5 with V3 test.

## The change

When a code is read, [stripes.js](../backend/scanner/stripes.js) looks for other places in the same picture that look like a barcode: many dark and light changes, all in one direction. If there is one, nothing is chosen, and the page says "A second barcode seems to be in view. Show one packet." The rule can only refuse. It never helps to accept a code. Otherwise this way reads exactly like Baseline.

## Results on the laptop

The real lab page in Chrome, with pictures in place of the camera.

| | Baseline | V3.1 test |
| --- | --- | --- |
| Your photos of two packets, 35: one was chosen | 14 | **1** |
| Your photos of one packet, 43: right | 12 | 12 |
| Generated, two packets, one hard to read, 12: one was chosen | 8 | **3** |
| Generated, two packets, both readable, 12: one was chosen | 0 | 0 |
| Generated, one packet, 152: right | 98 | 99 |
| Single packets refused by the new rule | – | 0 |
| Middle time, generated single packets | 175 ms | 194 ms |

- Limits were set on 24 of the photos. The other 54 were then opened. On those the first version refused 12 of 15 pairs with one readable code. One fault, also visible in a photo used for setting the limits, was fixed after that, which gave 14 of 15. So the second figure is not from unseen photos.
- Only 6 single photos could be read at all when looked at once, and they show two products. **How often the rule refuses a single packet by mistake is therefore not well known.** Tables, ruled lines or striped designs could cause it.
- The one wrong number in the generated set appears in both ways: the packet is swapped at the moment Start is tapped. It was there before.

## Phone test, iQOO, 27 December 2026

| | Baseline | V3.1 test |
| --- | --- | --- |
| Two packets, both whole barcodes in view, 10 scans each: one was chosen | 4 | **0** |
| One packet, 14 scans, six products: right | not tested | 12 |
| Refused although one packet was held | not tested | 1 |
| No code read | not tested | 1 |
| Wrong digits | not tested | 0 |

The refusal was on a Monster can. Something else may have been at the edge of the picture, so it is not certain that it was wrong. The scan without a code was a handling mistake, noted after the test. Two products were scanned three times instead of twice, each after a failed scan; all scans are counted. This is one phone and a small number of scans.

**20 more Monster scans, V3.1.** First 10: 7 right, 3 refused. Next 10, with photos: 10 right, 0 refused. With the first test, V3.1 refused 4 of 23 Monster scans; for one of them something else may have been in view. The photos show a floor with cables, slippers and a striped sock, so the cause may be the can's print or the background. No refused picture was kept.

## V3.2: a second look

One picture that seems to show a second barcode no longer refuses. It takes the vote away and asks for three clean pictures in a row. A second such picture refuses. If time runs out first, nothing is chosen.

| Laptop | V3.1 | V3.2 |
| --- | --- | --- |
| Photos of two packets, 35: one was chosen | 1 | 1 |
| Generated, one hard to read, 12: one was chosen | 3 | 3 |
| Monster photos, 10: right | 10 | 10 |
| Photos of one packet, 43: right | 12 | 12 |

The laptop does not show the false refusals of the phone, so **whether V3.2 has fewer of them is not known**. In the generated set V3.2 chose the old packet 1 or 2 times when it was swapped at the moment of the tap. The new rule took no part in those. Baseline and V3.1 did it in another run too.

## V3.2 phone test, realme, 27 December 2026

| | Baseline | V3.1 test | V3.2 test |
| --- | --- | --- | --- |
| Monster can alone, scans | 10 | 5 | 5 |
| Right | 9 | 4 | 3 |
| Refused although one packet was held | – | 0 | 0 |
| No code read | 1 | 1 | 2 |
| Two packets, 10 scans: one was chosen | not tested | not tested | **0** |

No wrong digits. Of the 10 scans with two packets, 8 were refused because of the second barcode and 2 read nothing. In one of those 2 the photo does not show both whole barcodes; one other scan has no photo. The realme gave no false refusals with V3.1 either, so **this does not show that V3.2 has fewer of them**. That needs the iQOO, where they happened. That test, 20 Monster scans, is put off until the phone is available.

## V3.3: V3 reading with the rule of V3.2

On the laptop, not committed:

| | V3 test | V3.2 test | V3.3 test |
| --- | --- | --- | --- |
| Earlier photos of one packet, 43: right | 16 | 12 | 16 |
| New Monster photos, 30: right | 25 | 23 | 22 |
| Photos of two packets, 44: one was chosen | 20 | 1 | 1 |
| Generated, one packet, 152: right | 106 | 96 | 106 |
| Generated, wrong digits (packet swapped at the tap) | 1 | 1 | 0 |

On the realme, 27 December 2026, Red Bull and Tedhe Medhe, 10 scans each: V3.2 9 right and 1 refused, V3.3 7 right, 1 refused and 2 without a code. No wrong digits. 10 more Red Bull scans with V3.2 and photos: 7 right, 3 without a code because of blur, 0 refused. So **the gain on the laptop did not show on the phone**, and V3.2 stays the version to go on with. The sample is small.

In 2 of the Monster photos both take the can's own print for a second barcode. A second look cannot help when the print looks the same in every picture.

**Tried and dropped:** asking that a place looks the same along the bars. It stopped the varied Monster pictures from being refused, but found only 15 instead of 22 of 23 second barcodes, mostly missing curved cans. Ignoring small pieces next to the code that was read changed nothing.

## Still open

- A second barcode that is mostly hidden, strongly blurred or very small is not noticed.
- Two barcodes that touch and run the same way can look like one.

## Steps of the phone test, about 10 minutes, 32 scans

You need the Red Bull can, Tedhe Medhe, Monster and three more packets, if possible with tables or stripes near the barcode.

1. Connect the iQOO by USB and unlock it. On the laptop, in `E:\Project 2\Tarazu`, type `node tools/start-version.mjs V3.1`. The line must end with **phone link set for 1 phone(s)**.
2. On the phone open **http://127.0.0.1:4187/**. The heading must be **Barcode check · V3.1**. Tap **Open camera**.
3. **Two packets, 20 scans.** Empty **Printed digits**. Set **Condition** to **Two packets**. Hold Red Bull and Tedhe Medhe side by side, both whole barcodes in view. Scan 5 times with **Baseline**, 10 times with **V3.1 test: refuses a second barcode**, then 5 times with **Baseline**. Good is **No accepted code**.
4. **One packet, 12 scans.** Set **Condition** to **Normal** and choose **V3.1 test**. Take six packets one after the other. Type the printed digits of each and scan it twice, with no other packet in view. If the page says that a second barcode seems to be in view, that is a false refusal: note the packet and go on.
5. Do not repeat a scan because of its result. If a single packet shows wrong digits, stop and take a screenshot.
6. Tap **Download results** before closing the page.

The rule is worth keeping if two packets are opened clearly less often than with Baseline and single packets are hardly ever refused.
