# Experiments

Not part of the scanner, not in the lab page and not in the hand-off format. Nothing here writes stock, prices or bills.

## V5: text on a label

[parse.js](../backend/labels/parse.js) turns recognized text into a draft: MRP, unit price, dates, lot, pack size. [review.js](../frontend/label-text/review.js) makes a person decide on every shown field. **It does not read pictures.** On the page you paste or type the text.

- MRP stays apart from unit price, discounts and net weight. A month stays a month. A shelf life is not turned into a date. Purchase cost, selling price and quantity are never proposed.
- Unclear means "unsure" with the options, never a guess. Batch numbers read by a camera are always "unsure".

**One OCR trial, on the laptop only:** the English reader built into Windows, offline, on 72 *generated* labels.

| | Right | Asks, right option listed | Not found | Wrong |
| --- | --- | --- | --- | --- |
| MRP | 20 | 40 | 12 | 0 |
| Pack size | 50 | – | 22 | 0 |
| Each date | 60 | – | 12 | 0 |

- Dotted printing, common on Indian packs, was almost never read.
- 12 batch numbers were wrong before the "always unsure" rule (B342 was read as 8342). The rule was added because of these labels, so they do not prove it.
- Hindi was tested only with typed text. No Hindi reader was available.
- Real packs: the barcode photos show almost no label text. One MRP heading was found, its price could not be read. **Real labels are therefore untested.**

## V5.1 to V5.7: a label photo read on the device

[label-reader](../frontend/label-reader/) takes a photo, you pull a frame around the code box, and PP-OCRv6 small (RapidOCR, Apache-2.0) reads it in the browser without internet. [code.js](../backend/labels/code.js) sorts the text into MRP, made or packed, best before, expiry and batch. A person marks each field as correct, wrong, unread or not printed. No stock, price or photo is saved.

- Models and engine (46 MB) are not in Git. `node tools/build-label-reader.mjs` takes them from a private folder and checks their hashes.
- Two dates without a heading are never told apart.
- The folder holds V5.7. V5.1 (under its old names, `v51-label`) to V5.6 are kept only as snapshots outside Git.

**V5.1 on the iQOO**, first two packs: 8 printed fields, 1 correct, 7 unread, 0 wrong. One frame took in the whole back panel. The other photo was sideways, which the page did not notice.

**New in V5.2**

- It tries the photo in all four directions and turns it itself.
- Headings in one column and values in another, at different heights, are matched only when both have the same kinds in the same order. One line missing or extra, and the dates and batch stay unread.
- Print along the other direction, such as a time, is cut off the end of a line.
- A large frame is pointed out. A failed offline save is repeated up to three times, then the page says so.

**V5.2 on the iQOO**, Salted Peanuts: 4 printed fields, 1 correct, 3 unread, 0 wrong. One good photo on the laptop had given 4 of 4, which said too little.

**New in V5.3**

- Sideways print is looked for harder and erased from the picture before the lines are read. If it touches a code without a clean gap, the batch stays unread.
- A net weight read as `2009`, or `ALLTAXES` without a space, no longer stops the match.
- Characters of the batch that the reader finds doubtful are named. `0`, `O`, `Q` and `D` always get a note.
- The results file holds the place of every text line, still no picture.

**On the laptop**, 21 random variations (frame, tilt, size, blur, light, turned) of 5 saved photos of 3 products, not used for tuning. The photos themselves were known, so this does not show how a new product is read. Right / unread / wrong:

| Field | V5.2 | V5.3 |
|---|---|---|
| Salted Peanuts: made, expiry (each) | 5 / 4 / 0 | 8 / 1 / 0 |
| Salted Peanuts: batch | 2 / 4 / 3 | 8 / 1 / 0 |
| Salted Peanuts: MRP | 9 / 0 / 0 | 9 / 0 / 0 |
| Tedhe Medhe: made, expiry (each) | 2 / 7 / 0 | 2 / 7 / 0 |
| Tedhe Medhe: batch | 2 / 0 / 7 | 2 / 0 / 7 |
| Can, dotted print: made, expiry (each) | 1 / 2 / 0 | 1 / 2 / 0 |

- The Tedhe Medhe batch is shown as `D0` for `DQ`, and pale print is often missed. **Look at every character.**

**V5.3 on the iQOO**, two products new to it: Lay's Wavy 3 correct, 1 unread. Pepsi can (dotted print) 4 unread. None wrong.

**New in V5.4**

- The picture is also tried slightly blurred, which joins printed dots. The treatment that gives more readable text is used.
- `USE BY` and `PKD ON` right before a date name it.
- A time after a batch number is cut off, only at a visible space.
- An MRP whose rupee sign was not read needs a space before it and a clear end, and all readings must agree. The page says that the sign is missing.
- A batch number that only one of the three readings gives is not shown.

**On the laptop**, 26 new random variations of 7 saved photos of 5 products, not used for tuning. Lay's and Pepsi were new for V5.3 but are known to V5.4. Right / unread / wrong:

| Field | V5.3 | V5.4 |
|---|---|---|
| Pepsi, dotted: made, expiry (each) | 0 / 6 / 0 | 6 / 0 / 0 |
| Pepsi: MRP | 2 / 3 / 1 | 6 / 0 / 0 |
| Pepsi: batch | 0 / 6 / 0 | 0 / 6 / 0 |
| Lay's: batch | 0 / 6 / 0 | 6 / 0 / 0 |
| Lay's: MRP, made, expiry (each) | 6 / 0 / 0 | 6 / 0 / 0 |
| Salted Peanuts: all four (each) | 6 / 0 / 0 | 6 / 0 / 0 |
| Tedhe Medhe: made, expiry (each) | 2 / 4 / 0 | 2 / 4 / 0 |
| Tedhe Medhe: batch | 2 / 1 / 3 | 1 / 2 / 3 |
| Red Bull can: made | 1 / 1 / 0 | 1 / 1 / 0 |
| Red Bull can: expiry | 0 / 2 / 0 | 0 / 2 / 0 |

**V5.4 on the iQOO**, four products it already knew: 16 printed fields, 13 correct, 3 unread, 0 wrong. Tedhe Medhe 3 of 4, Lay's 4 of 4, Salted Peanuts 4 of 4, Pepsi can 2 of 4. Two unread fields (Tedhe Medhe MRP, Pepsi batch) were marked as not printed by the tester and are counted as unread here. It took 12 to 46 seconds a pack. **No product new to it was tested.**

**New in V5.5: only speed**

- The same line is never read twice, and strokes inside a line are not checked for being sideways print.
- A clearly upright photo is not tried in the other directions. A clearly read one is not tried blurred.
- The results file says how long each model took.

**On the laptop**, 104 random variations of the saved photos, the last 26 made after the last change. Right / wrong fields:

| Pictures | V5.4 | V5.5 |
|---|---|---|
| 78 used while choosing | 214 / 11 | 214 / 11 |
| 26 new ones | 66 / 5 | 66 / 5 |
| Work for the models, estimated from their input sizes | 100% | about 59% |

- Smaller pictures and shorter text strips were faster still, but lost 13 of 142 fields on new pictures, so they are not used.
**V5.5 on the iQOO**, two cans it already knew: 8 printed fields, 5 correct, 3 unread, 0 wrong, in 4.6 and 7.1 seconds. Red Bull prints MRP and batch without a heading, so they stayed unread although every character was read right.

**New in V5.6**

- "Found, but not sure what it is": prices and codes that at least two of the three readings agree on, listed only while MRP or batch is empty. A person taps what it is and can correct it.
- A chosen value still counts as **unread** for the reader. The results file keeps what was found and what the person made of it.
- The reading itself is the same as in V5.5.
- With the text saved from the phone, the list gave `125.00` and `6482` for Red Bull and `U 7467A16J26` for Pepsi (printed: `V`). Tedhe Medhe, without an MRP in the frame, gave an empty list.

**V5.6 on the realme**, two products it already knew: 8 printed fields, 3 read, 5 unread, 0 wrong, in 5.7 and 7.8 seconds. Two of the five were solved with the list. For Red Bull the list offered `3125.00`, because the ₹ sign was read as a 3. For Salted Peanuts every value was read, but the last heading was outside the frame, so nothing was matched.

**New in V5.7: only the rules, the reading is the same**

- The heading of the price per gram may be missing if the frame ends where it would be. Any other missing line still means that nothing is matched.
- A date such as `13/04/276` keeps its place in the column but gives no value. A clean reading of it is shown with a warning.
- A listed price without a ₹ sign has a warning. If one reading has `125.00` and others `3125.00`, both are listed.
- Pieces of dates and the price per ml are no longer listed.

- **V5.7 on the realme**, one pack it already knew (Lay's): 4 of 4 printed fields correct in 6.9 seconds. None of the new rules was needed for it.
- No product new to the reader has been tested since V5.3. `node --test test/label-reader.test.mjs` and `node tools/check-label-reader.mjs` use made-up labels.

## V6: hand-off trial

[practice-ledger.js](../backend/handoff/practice-ledger.js) is a **stand-in for the teammate's app**, kept in memory. The scanner side is the real gate, session and V2 hand-off format. It runs only as tests:

```powershell
node --test test/v6-handoff.test.mjs
```

Shown with a fictional shop: 50 in, five in the cart, one taken out, four sold once, 46 left after a restart. Repeats, late answers, a wrong shop and a conflict change nothing. **Not shown:** the real app, its storage, screens, sync or a real phone. The three open questions in [HANDOFF.md](HANDOFF.md) stay open for the teammate.
