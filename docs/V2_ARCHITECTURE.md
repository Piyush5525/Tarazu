# V2 architecture

V2 answers one question: which product does this shop mean by this barcode? It runs offline on the phone, and a person confirms every answer. V1 reading settings are unchanged.

```mermaid
flowchart LR
  C[Camera] --> R[V1 reader and gate] --> N[Normalise]
  N -->|fails validation| I[INVALID]
  N -->|several codes| M[AMBIGUOUS]
  N --> H[Shop links] --> D[Decide]
  N --> P[Public list, exact number] --> D
  D --> K[Candidate] --> Q[Person checks] --> A[App]
```

| File | Job |
| --- | --- |
| [normalize.js](../backend/products/normalize.js) | One reading to one identity. Uses the pinned V1 validators. |
| [mappings.js](../backend/products/mappings.js) | What a list of link events means: active, removed or conflict. |
| [store.js](../backend/products/store.js) | Memory and IndexedDB storage with the same methods. Replaceable. |
| [catalogue.js](../backend/products/catalogue.js) | Public list: checked on load, exact lookup. |
| [decide.js](../backend/products/decide.js) | Evidence to one of seven outcomes. No storage, no clock. |
| [session.js](../backend/products/session.js) | One scan at a time: use, link, correct, cancel. Refuses late answers. |
| [contract.js](../backend/products/contract.js) | The hand-off object and its runtime check. |
| [panel.js](../frontend/scanner/product-panel.js), [speed.js](../backend/products/speed.js) | Developer lab only. Loaded when the switch is turned on. |

## Offline storage

```mermaid
flowchart TB
  SW[Service worker cache] --> F[Page, reader, V2 code, public list]
  IDB[(IndexedDB tarazu-v2-lab)] --> E[Link events, never edited]
  IDB --> T[Practice items]
  E --> V[Current meaning, worked out on each lookup]
```

The practice database is separate from any app data. Android may clear a site's storage when the phone is very full, so the real app must keep links in its own synced ledger.

## Reused from the old project

All from `Piyush5525/Tarazu-Hackathon` at `489cf0ac469e857fe3bae6ebb7c185592659e861`, fetched by [setup.mjs](../tools/setup.mjs), checked by SHA-256 and kept out of Git.

| Source | Decision | Notes |
| --- | --- | --- |
| `shared/core/shop/gtin.ts`, `scan-read.ts`, `gs1.ts` | Reused unchanged | Shop numbers written with 14 digits, and 8-digit ones, were not marked as shop numbers. V2 adds that check. |
| `shared/core/shop/name-check.ts` | Reused unchanged | One shared word counts as a match ("Red Label" and "Red Bull"). V2 also compares brand and pack size. |
| `.../C3_Product_Catalogue/extracted/india_catalogue.json` and its licence notice | Reused unchanged | ODbL. See the [catalogue audit](V2_CATALOGUE_AUDIT.md). |
| `shared/core/ledger/barcode.ts` | Only the V1 label pattern. Lookup rewritten | The direct link was returned before other spellings were checked, and the last link won silently. |
| `shared/core/shop/catalogue.ts`, `frontend/src/lib/catalogue.ts` | Idea only | Needs two more packages for the same exact lookup. |
| `shared/core/import/*`, `scan-session.ts`, `ItemBarcodes.tsx`, scan page | Studied only | Tied to the old ledger and screens. A spreadsheet "code" opened items without anyone confirming it. |

The old repository has no general licence. Its code is fetched for this private project and not published here.
