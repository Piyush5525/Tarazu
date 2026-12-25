# V2 public product list audit

Repeat with `npm.cmd test`, then `node tools/audit-catalogue.mjs`.

**Source:** PackSense India, 3 December 2026, made from Open Food Facts. Contains data from Open Food Facts (https://openfoodfacts.org), available under the Open Database License. The publisher's page also states ODbL.

| Check | Result |
| --- | --- |
| Products | 22,008 |
| Unique numbers | 22,008, none repeated |
| Wrong check digits | 0 |
| Starting with 890 | 18,317 (83%) |
| Missing names | 0, but community quality: 2,639 are one word and some are nonsense |
| Missing brands | 4,939 (22%) |
| No usable pack size | 13,756 (63%) |
| No category | 14,250 (65%) |
| Shop-type numbers, never suggested | 127 |
| Pack size also written in the name | 805, of which 36 disagree |
| Same name and brand on several barcodes | 2,826, so a name alone cannot identify a pack |
| Variant field | None. Always `null` |
| Size | 2.0 MB |

**Coverage of real shops: NOT TESTED.** Of the three packets used in our phone tests, Red Bull and Lay's are listed and Tedhe Medhe `8909081007224` is not. The 30-product test would measure this.

## Licence

- **Lab use:** the file is fetched into an ignored folder, not committed. The lab shows the credit and the licence notice.
- **Before release:** show the Open Food Facts credit in the app, include the licence notice, and offer the reduced list under ODbL, because it is a changed database that would be given to others. Keep it apart from shop data. This is our reading of the licence, not legal advice.

## Company number experiment

Question: can the first digits of a barcode show that a chosen item is wrong? They do not reliably identify a brand: company numbers differ in length and one company has many brands. The rule learned words from 70% of the list and was judged on the 6,613 products it had not seen.

| First digits used | Products judged | Brands | No evidence | Correct item wrongly warned | Random wrong item caught | Wrong item from same first digits caught |
| --- | --- | --- | --- | --- | --- | --- |
| 7 | 5,456 | 1,526 | 1,157 | 9.5% | 68.9% | 9.8% |
| 8 | 4,635 | 1,086 | 1,978 | 7.5% | 78.2% | 7.1% |
| 9 | 3,849 | 793 | 2,764 | 5.7% | 83.9% | 5.6% |
| *Exact entry (what V2 uses)* | *6,613* | | | | *97.2%* | |

**Decision: not included in V2.** It bothers people on about 1 correct item in 10 to 18 and misses most mix-ups inside one company. It would have warned about Red Bull on Tedhe Medhe. The random wrong items come from the same list, so real mistakes may be harder to catch. The exact-entry figure applies only to barcodes that are in the list.
