# V2 link safety

## The Tedhe Medhe and Red Bull mix-up

Reported digits: Tedhe Medhe `8909081007224` (EAN-13), Red Bull `90162602` (EAN-8). Both check digits are valid. The link between number and product comes from the owner's packets.

"Old code" means the old lookup files were run with these numbers and a made-up shop.

| Possible cause | Old project | V2 |
| --- | --- | --- |
| A. Wrong decoding | Not seen for these two in our phone tests | Every one-digit misread of the packet is refused |
| B, J. Wrong tap saves a wrong link | **Reproduced in old code.** Every later scan opens Red Bull | Separate step with checks, "Wrong item?" and history |
| C. Wrong public suggestion | Not the case here: this Tedhe Medhe is not in the list | A suggestion is never a product |
| D. Wrong variant | Not the cause of this case | Exact number only. A variant is part of the link |
| E. Two spellings of one code | **Reproduced in old code.** 13 and 14 digits opened two items | One key for all spellings |
| F. Old result reused | Not tested in the old screen | Late answers are refused as STALE |
| G. Two phones | **Reproduced in old code.** One link silently disappears | CONFLICT until a person settles it |
| H. Wrong spreadsheet code | **Reproduced in old code.** Opens the item with no confirmation | Suggestion until confirmed |
| I. Two packets | Seen in phone tests when only one was readable | Blocked if both are read. Not solved if one is unreadable |

**Conclusion: PARTIALLY VERIFIED.** B, G and H each reproduce the fault exactly. Which one happened on the original phone is not proven, because its shop data was not available.

## Saving a link

```mermaid
flowchart TD
  C[Person picks an item] --> P[Propose: nothing saved]
  P --> K[Shows digits, item, size, public name, item it replaces]
  K --> T{Every check ticked?}
  T -->|no| N[Refused]
  T -->|yes| H{Link changed meanwhile?}
  H -->|yes| R[Refused, scan again]
  H -->|no| S[Saved once, even after a double tap]
```

## Correcting a wrong item

```mermaid
flowchart LR
  W[Wrong item?] --> U[Removal event added] --> B[Old link kept in history]
  U --> A[App told to take back this scan's item]
  U --> C[Choose the right item, same checks]
```

## Two phones

```mermaid
flowchart TD
  A[Phone 1 links to item X] --> S[Both events kept]
  B[Phone 2 links to item Y] --> S
  S --> C[CONFLICT on both phones] --> P[Person chooses] --> O[New event replaces both]
```

Each event names the events it replaces. Clocks and order of arrival never decide. A removal on one phone and a new link on another is also a conflict, so a removed link cannot come back by itself.

## What remains possible

- A person can tick every check and still save a wrong link when the public list does not have the barcode. This Tedhe Medhe is such a case. The next scan shows the wrong name with "Wrong item?".
- If the public entry itself is wrong, the warning appears on every scan of that item. That is deliberate for now.
- Events from other phones are trusted. Login and sync protection belong to the app.
