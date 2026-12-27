# V4: photos and failure analysis

Status: **tools only**. There is no V4 page or address. Nothing was trained, downloaded or uploaded.

## The tool

```powershell
node tools/dataset.mjs E:\Tarazu-private --out E:\Tarazu-private\v4-report.json
```

It reads the training ZIPs from the lab and changes nothing. The report holds no pictures.

- **Checks:** digits stored as text, right check digit, photo present and readable, size as recorded, box inside the picture.
- **Repeats:** the same attempt exported twice, identical photos, nearly identical photos.
- **Causes kept apart:** wrong digits, several codes, one of two packets selected, rejected by validation, too few frames agreed, no barcode in the picture, cut off, not legible, visible but not decoded, wrong product link. The last five need a person who looked at the photo. Without that it says "cause not labelled".
- **Fair split:** photos that share a session, a product, a source or a look stay on one side. Generated photos are never used as unseen test photos. With fewer than 5 independent groups it refuses to split.

Facts a person adds go in a separate `labels.json`; the format is at the top of [dataset.mjs](../tools/dataset.mjs).

## What your photos say

78 photos, 11 sessions, 4 labelled products, no repeats. Only **4 independent groups**, so a fair split is not possible yet.

## Would a model that finds the barcode help?

**Not supported by your photos.** To imitate a perfect finder, each one-packet photo that the scanner misses was cut into many pieces, at three sizes and several angles, plain and with evened light:

| 43 one-packet photos | |
| --- | --- |
| Read by the scanner's V3 views, no finder needed | 17 |
| Read only from a cut-out piece | 2 |
| Not read from any piece | 24 |

So finding the barcode is mostly not the problem. The bars themselves are too blurred, small, cut off or bent. A finder could have added 2 of 43 at best in this test, and all photos come from 4 independent groups with two main products. That is too little evidence for training or adding a model. Ask again after the photos below exist.

**Checked again on 27 December 2026.** Of 7 newer single-packet photos from missed scans, 3 were blurred Red Bull photos that no view could read. The other 4 were Monster photos cut into pieces: 2 could be read from a piece, and one of those also by enlarging the whole picture. Still no case for a trained finder.

## What to photograph next

In the lab tick **Training photos only**. Type the printed digits first. Keep the photo of **every** attempt, not only the failed ones.

- At least **30 different products**, 5 to 10 photos each: cans, bottles, shiny packets, small barcodes, boxes.
- Both phones, on at least 3 different days and in 3 places, for example shop counter, window and evening lamp.
- For each product: one easy, one slanted, one far away, one with glare, one in shadow.
- 50 photos **without** a barcode: front sides, text, stripes.
- No faces, no papers, no other people's things in the picture.
- Set 10 products aside **before** looking at any result. They are only for the final test. The packets of the 360-scan test may never be used for building.
