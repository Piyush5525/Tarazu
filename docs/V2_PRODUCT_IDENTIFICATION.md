# V2 product identification

The order below is fixed. Conflicts are checked before any saved link is returned. Popularity, recent scans and similar numbers or names are never used to choose.

```mermaid
flowchart TD
  S[Attempt] --> A{Several codes seen?}
  A -->|yes| AM[AMBIGUOUS]
  A -->|no| V{Valid?}
  V -->|no| IN[INVALID]
  V -->|yes| X{Open links disagree?}
  X -->|yes| CO[CONFLICT]
  X -->|no| L{Active link, item available?}
  L -->|confirmed by a person| LI[LINKED]
  L -->|from a spreadsheet| SU[SUGGESTED]
  L -->|no| O{Shop's own number?}
  O -->|yes| SH[SHOP_LABEL]
  O -->|no| P{Exact entry in public list?}
  P -->|yes| SU
  P -->|no| UN[UNKNOWN]
```

## Known product

```mermaid
sequenceDiagram
  Person->>Scanner: shows packet
  Scanner->>Person: digits, name, brand, size, warnings
  Person->>Scanner: Yes, use for this scan
  Scanner->>App: handoff, nothing saved
```

## Unknown product

```mermaid
flowchart LR
  U[UNKNOWN or SUGGESTED] --> C[Cancel or rescan]
  U --> P[Person chooses an item] --> O[Use once, no link]
  P --> S[Save link: separate step with checks]
```

## Barcode rules

- Identifiers are text. The raw text and format are kept.
- UPC-A, UPC-E, EAN-13 and GTIN-14 spellings of one number share one 14-digit key.
- Eight digits are UPC-E only when the reader says so.
- A carton's first digit is kept, so a carton is never its packet.
- Shop labels have their own kind of key and cannot meet a product barcode.
- Nothing is guessed: one wrong digit is INVALID, not "close to" something.
- Formats are the seven line codes V1 reads. QR and DataMatrix are not read.
- A GS1 label may carry a batch or date. V2 ignores them; dates belong to V5.

## Two packets

If two codes were read at any time in the attempt, there is no choice, use or link. If the second barcode is unreadable, the scanner cannot know it is there. **This is not solved.** The person must compare name and digits each time.
