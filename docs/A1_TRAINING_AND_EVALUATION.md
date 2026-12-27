# A1: training and evaluation

**Practice data only.** 20 made-up shops, 36 products each, 520 days. How well this works in a real shop is not known. Nothing here is approved for production.

Command: `npm.cmd run train:a1` · Output: `E:\Tarazu-private\t1-a1\training`, never in Git

| | |
| --- | --- |
| Product-days | 330,927 |
| Rows to fit, to choose | 42,873 and 19,616 |
| Fit time | tree 0.24 s, boosted trees 7.1 s |
| Whole pipeline | 126 s, 2 threads, at most 388 MB, no GPU |
| Repeat run | gave the identical model file and final results |

**Split by time:** fit before day 340, choose on days 340–430, final test on days 430–520. Four shops and two product families were kept out of the fit. Choices were made before the final period was opened. One rule came after it: no 30-day estimate for new products, because they were about 31% too low.

## Final test

Average miss as a share of what was sold (WAPE). Lower is better.

| Method | 7 days | 15 days | 30 days |
| --- | --- | --- | --- |
| Same as last period | 25.3% | 17.9% | 13.9% |
| Average of 7 days | 25.3% | 22.1% | 19.4% |
| Average of 14 days | 21.8% | 18.1% | 16.2% |
| Average of 28 days | 20.0% | 16.0% | 14.1% |
| Average of 56 days | 19.7% | 15.4% | 13.5% |
| Same weekday | 19.9% | 16.1% | 14.1% |
| Exponential smoothing | 19.5% | 15.3% | 13.2% |
| TSB, for slow goods | 19.2% | 15.1% | 13.1% |
| Trained small tree | 19.3% | 15.0% | 13.1% |
| Trained boosted trees | 18.8% | 14.6% | 12.8% |
| **Used in the lab** | **18.8%** | **14.7%** | **13.2%** |
| Windows tested | 7,004 | 4,181 | 1,678 |

- **7 and 15 days:** the trained model is used. Its lead over the best simple method is small: 0.4 points.
- **30 days: rejected.** It was worse for slow goods (53.2% against 50.5%) and for goods with gaps in their records (16.8% against 15.2%). Exponential smoothing is used.
- **Shops never seen:** 20.4% against 20.7% for TSB at 7 days, 16.1% against 16.5% at 15 days.
- **Range:** meant to hold 80% of cases, held 81.5%, 82.6% and 77.7%.
- **No estimate given:** 2.4% of cases, for too little history.

## Audit of 27 December 2026

**A diagnostic after a change, on a test period that had been seen before. Not a fresh validation.** Nothing was trained. The kept model and records were only read. The recalculation first gave exactly the saved numbers above.

The table above contains 47 cases of 30 days for new products. The lab no longer gives an estimate for those. This is what the lab really gives now:

| | 7 days | 15 days | 30 days |
| --- | --- | --- | --- |
| Cases | 12,147 | 11,414 | 9,254 |
| Declined: under 14 known days | 281 | 268 | 232 |
| Declined: new product | 0 | 0 | 169 |
| **Estimate given** | **11,866** | **11,146** | **8,853** |
| of these, compared with sales | 7,004 | 4,181 | 1,631 |
| left out: shelf empty on some day | 3,539 | 4,974 | 4,595 |
| left out: records missing on some day | 982 | 1,067 | 846 |
| left out: both | 341 | 924 | 1,781 |

On the compared cases:

| | 7 days | 15 days | 30 days |
| --- | --- | --- | --- |
| Lab: average miss (MAE), pieces | 9.66 | 16.61 | 32.06 |
| Lab: miss as share of sales (WAPE) | 18.8% | 14.7% | 12.7% |
| Lab: too high or too low (bias) | +1.0% | +1.6% | −0.8% |
| Simple method on the same cases | TSB | TSB | the lab uses the simple method itself |
| Its MAE, WAPE, bias | 9.89, 19.2%, +2.0% | 17.03, 15.1%, +2.0% | the same as the lab |

- **30 days looks better than before (13.2% to 12.7%) only because the hardest 47 cases are no longer counted.** The method did not improve. On those 47 it missed by 31.5% and was 31% too low.
- **The trained model has no part in the 30-day estimate.** At 7 and 15 days its lead is 0.4 points.
- Most 30-day estimates (7,222 of 8,853) could not be compared fairly. The 12.7% speaks for the other 1,631 only.
- **Everything here is measured against recorded sales.** For periods with an empty shelf, recorded sales are too low, so they are left out. Against those recorded sales the lab would be 25.0%, 18.0% and 16.2% off. That is not its error against what people wanted to buy.
- **Lost demand in a real shop: not measured.** A shop does not write down what it could not sell. The figures on "true demand" below exist only because these shops are made up.
- **Not measured:** accuracy when days are missing, because the sales of a missing day are not known.

**Time split.** No period to be forecast crosses day 340 or day 430. The last ones end on day 339 (fit) and day 429 (choice), and the final test starts on day 430. Early forecasts look back at older sales, as they would in a shop. Inside the final test the periods overlap each other, because a new one starts every 5 days, so the case counts are not independent.

Repeat, into a new folder: `python backend/training/audit.py E:\Tarazu-private\t1-a1\audit-NEW`. Versions: [requirements.txt](../backend/training/requirements.txt). Result: `E:\Tarazu-private\t1-a1\audit-2026-12-27\audit.json`.

## Where it is weak

- In periods when the shelf ran empty, it is slightly worse than the simple method at guessing true demand (22.0% against 21.5% at 7 days).
- For goods that then sold nothing in a week, it still expected 2.4 pieces on average.
- **In a simulated shop the trained model brought almost nothing:** 5.31% of days without stock, the same as with the simple method; 9.13 against 9.34 lost units per 100; 1.43% against 1.46% expired. A 7-day average did worse, with 6.23% of days without stock.

So a simple method would do nearly as well. Keep the comparison and repeat it on real records before relying on the model.

The earlier app's forecaster was also run on this data. It missed by more than 200%, because it was made for far larger volumes. That says nothing about its accuracy where it belongs.

## On the phone

The model is a 36 KB list of numbers, read by [backend/forecast/model.js](../backend/forecast/model.js). It gave the same 39,841 numbers as the training program on 1,500 held-out cases. No training happens on a phone.

## Before real use

At least 8 weeks of real sales from several shops, with permission, with stock counts and with days of missing records marked. Run the same comparison. Accept the model only if it beats the best simple method for every kind of product.
