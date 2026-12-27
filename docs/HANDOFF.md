# Scanner to app hand-off, version 1

For the person building the app screens, ledger, billing, import and sync. It describes what the scanner gives you, what you must do with it, and what we need from you. Status: **V2 ready for teammate integration review. Physical validation is incomplete.** The three questions at the end are open. See the [test results](V2_TEST_RESULTS.md).

The scanner side never changes stock, sales, money or your ledger. Types: [contract.d.ts](../backend/products/contract.d.ts). Runtime check: `validateCandidate(candidate)` in [contract.js](../backend/products/contract.js) returns a list of problems, empty when fine.

## The flow

```mermaid
sequenceDiagram
  participant P as Person
  participant A as App screen
  participant S as ScanSession
  participant L as Your storage
  A->>S: begin()
  A->>S: identify(attemptId, reading)
  S->>L: eventsFor(shop, barcode), product(shop, id)
  S-->>A: candidate
  A->>P: show digits, name, size, warnings
  P->>A: "Yes, use for this scan"
  A->>S: useOnce(candidate)
  S-->>A: handoff
  A->>A: your cart or stock entry, still unsaved
```

```js
const session = new ScanSession({
  shopId, store, catalogue, person, deviceId,
  mayCorrect: role === "owner",          // may replace or remove a link
  onWithdraw: (handoffId) => {},         // take this item off the unsaved list
});
const attemptId = session.begin();
const r = await session.identify(attemptId, { accepted, seen });
if (!r.ok) return;                       // STALE: ignore it silently
show(r.candidate);
const u = await session.useOnce(r.candidate, { productId, checked });
if (u.ok) addToCart(u.handoff);
```

- `accepted` is the raw reading the camera gate accepted, `{ text, format }`, or `null`. `seen` is every raw reading of that attempt.
- Call `cancel()` when the scanner closes, `setShop()` when the shop changes and `begin()` for each new scan. Older answers then return `STALE`.

## Candidate fields

Every field is always present. `null` means **not known**, never zero or empty.

| Field | Source and meaning |
| --- | --- |
| `schemaVersion` | Always 1. Refuse other versions. |
| `attemptId`, `revision` | One id per scan. `revision` goes up when the same scan is looked up again, for example after a link is corrected. Only the newest counts. |
| `shopId` | The shop the lookup was made for. |
| `rawBarcode`, `format` | Exactly what the camera read. Text, never a number. `null` when several codes were seen. |
| `normalizedGTIN` | 14 digits, leading zeros kept. `null` for shop labels. |
| `lookupStatus`, `reason` | See the examples. |
| `productId`, `variantId` | Your ids. Only with `LINKED`. |
| `productName`, `brand`, `variant`, `packSize`, `unit`, `category` | From your product record (`LINKED`) or the public list (`SUGGESTED`). |
| `mrpPaise`, `sellingPricePaise`, `manufacturingDate`, `expiryDate`, `batchNumber` | Always `null`. A barcode does not hold them. Selling price comes from your records. |
| `source` | `shop_link`, `shop_import`, `public_catalogue` or `none`. |
| `requiresConfirmation` | Always `true`. |
| `warnings` | Show each one. See the table below. |
| `options` | Products involved in a conflict or an unconfirmed import. |

## One example per outcome

### LINKED

One confirmed link in this shop. The only outcome with a `productId`.

```json
{
  "schemaVersion": 1,
  "attemptId": "fictional-shop-9",
  "revision": 1,
  "shopId": "fictional-shop",
  "rawBarcode": "90162602",
  "format": "EAN8",
  "normalizedGTIN": "00000090162602",
  "lookupStatus": "LINKED",
  "productId": "red-bull",
  "variantId": null,
  "productName": "Red Bull",
  "brand": "Red Bull",
  "variant": null,
  "packSize": 250,
  "unit": "ml",
  "category": null,
  "mrpPaise": null,
  "sellingPricePaise": null,
  "manufacturingDate": null,
  "expiryDate": null,
  "batchNumber": null,
  "source": "shop_link",
  "requiresConfirmation": true,
  "warnings": [],
  "reason": "CONFIRMED_SHOP_LINK",
  "options": []
}
```

### SUGGESTED

The public list, or an unconfirmed spreadsheet row, has a name. Do not pre-select it.

```json
{
  "schemaVersion": 1,
  "attemptId": "fictional-shop-2",
  "revision": 1,
  "shopId": "fictional-shop",
  "rawBarcode": "90162602",
  "format": "EAN8",
  "normalizedGTIN": "00000090162602",
  "lookupStatus": "SUGGESTED",
  "productId": null,
  "variantId": null,
  "productName": "Red Bull Energy Drink",
  "brand": "Red Bull",
  "variant": null,
  "packSize": 250,
  "unit": "ml",
  "category": "Beverages",
  "mrpPaise": null,
  "sellingPricePaise": null,
  "manufacturingDate": null,
  "expiryDate": null,
  "batchNumber": null,
  "source": "public_catalogue",
  "requiresConfirmation": true,
  "warnings": [],
  "reason": "PUBLIC_NAME_NOT_CONFIRMED",
  "options": []
}
```

### UNKNOWN

Valid barcode, no confirmed product.

```json
{
  "schemaVersion": 1,
  "attemptId": "fictional-shop-1",
  "revision": 1,
  "shopId": "fictional-shop",
  "rawBarcode": "8909081007224",
  "format": "EAN13",
  "normalizedGTIN": "08909081007224",
  "lookupStatus": "UNKNOWN",
  "productId": null,
  "variantId": null,
  "productName": null,
  "brand": null,
  "variant": null,
  "packSize": null,
  "unit": null,
  "category": null,
  "mrpPaise": null,
  "sellingPricePaise": null,
  "manufacturingDate": null,
  "expiryDate": null,
  "batchNumber": null,
  "source": "none",
  "requiresConfirmation": true,
  "warnings": [],
  "reason": "NO_VERIFIED_MAPPING",
  "options": []
}
```

### SHOP_LABEL

The shop's or scale's own number. Never looked up in the public list.

```json
{
  "schemaVersion": 1,
  "attemptId": "fictional-shop-3",
  "revision": 1,
  "shopId": "fictional-shop",
  "rawBarcode": "ABC-123",
  "format": "Code128",
  "normalizedGTIN": null,
  "lookupStatus": "SHOP_LABEL",
  "productId": null,
  "variantId": null,
  "productName": null,
  "brand": null,
  "variant": null,
  "packSize": null,
  "unit": null,
  "category": null,
  "mrpPaise": null,
  "sellingPricePaise": null,
  "manufacturingDate": null,
  "expiryDate": null,
  "batchNumber": null,
  "source": "none",
  "requiresConfirmation": true,
  "warnings": [],
  "reason": "NUMBER_BELONGS_TO_THIS_SHOP",
  "options": []
}
```

### CONFLICT

Linked to different items. Show all `options`, choose none.

```json
{
  "schemaVersion": 1,
  "attemptId": "fictional-shop-14",
  "revision": 1,
  "shopId": "fictional-shop",
  "rawBarcode": "8909081007224",
  "format": "EAN13",
  "normalizedGTIN": "08909081007224",
  "lookupStatus": "CONFLICT",
  "productId": null,
  "variantId": null,
  "productName": null,
  "brand": null,
  "variant": null,
  "packSize": null,
  "unit": null,
  "category": null,
  "mrpPaise": null,
  "sellingPricePaise": null,
  "manufacturingDate": null,
  "expiryDate": null,
  "batchNumber": null,
  "source": "none",
  "requiresConfirmation": true,
  "warnings": [],
  "reason": "LINKED_TO_DIFFERENT_ITEMS",
  "options": [
    {
      "productId": "tedhe",
      "variantId": null,
      "productName": "Tedhe Medhe",
      "brand": "Bingo",
      "variant": null,
      "packSize": null,
      "unit": null
    },
    {
      "productId": "red-bull",
      "variantId": null,
      "productName": "Red Bull",
      "brand": "Red Bull",
      "variant": null,
      "packSize": 250,
      "unit": "ml"
    }
  ]
}
```

### INVALID

Failed validation. `reason` says why. Nothing was looked up.

```json
{
  "schemaVersion": 1,
  "attemptId": "fictional-shop-4",
  "revision": 1,
  "shopId": "fictional-shop",
  "rawBarcode": "8909081007225",
  "format": "EAN13",
  "normalizedGTIN": null,
  "lookupStatus": "INVALID",
  "productId": null,
  "variantId": null,
  "productName": null,
  "brand": null,
  "variant": null,
  "packSize": null,
  "unit": null,
  "category": null,
  "mrpPaise": null,
  "sellingPricePaise": null,
  "manufacturingDate": null,
  "expiryDate": null,
  "batchNumber": null,
  "source": "none",
  "requiresConfirmation": true,
  "warnings": [],
  "reason": "CHECK_DIGIT_WRONG",
  "options": []
}
```

### AMBIGUOUS

More than one barcode in the attempt. Ask for one packet.

```json
{
  "schemaVersion": 1,
  "attemptId": "fictional-shop-5",
  "revision": 1,
  "shopId": "fictional-shop",
  "rawBarcode": null,
  "format": null,
  "normalizedGTIN": null,
  "lookupStatus": "AMBIGUOUS",
  "productId": null,
  "variantId": null,
  "productName": null,
  "brand": null,
  "variant": null,
  "packSize": null,
  "unit": null,
  "category": null,
  "mrpPaise": null,
  "sellingPricePaise": null,
  "manufacturingDate": null,
  "expiryDate": null,
  "batchNumber": null,
  "source": "none",
  "requiresConfirmation": true,
  "warnings": [],
  "reason": "SEVERAL_BARCODES_IN_VIEW",
  "options": []
}
```

## After the person says yes

`useOnce()` returns a handoff. This is the only thing to put in a cart or stock entry. `basis` is `LINKED_PRODUCT`, or `PERSON_SELECTED` when the person picked the item by hand.

```json
{
  "handoffId": "fictional-shop-10",
  "candidate": "the LINKED example above",
  "item": {
    "productId": "red-bull",
    "variantId": null,
    "productName": "Red Bull",
    "brand": "Red Bull",
    "variant": null,
    "packSize": 250,
    "unit": "ml"
  },
  "basis": "LINKED_PRODUCT",
  "warnings": [],
  "checked": [],
  "confirmedBy": "tester",
  "confirmedAt": "2026-12-25T00:00:00Z"
}
```

- Pressing twice returns the **same** `handoffId`. Two real scans of the same product give two ids. Do not merge them by product.
- Using an item never saves a link.

## Saving a link: always a second step

1. `proposeLink(candidate, { productId, variantId })` saves nothing. It returns the full barcode, the item, what the public list says, the item it would replace, and `checks`.
2. Show all of it, with one tick box per check.
3. `confirmLink(proposalId, { checked, typedDigits })` saves only when every check is ticked. `typedDigits` is needed only when `needsTypedDigits` is true.

"Wrong item?" calls `removeLink(candidate)`. The old link stays in the history. If the item was already handed over in this scan, `onWithdraw` tells you to take it off. Saved bills are never touched; correcting those is yours.

| Check or warning | Meaning |
| --- | --- |
| `COMPARE_DIGITS` | Short barcode. Half of a long one can look like it. |
| `LABEL_LOOKS_LIKE_DAMAGED_BARCODE` | A label with product-barcode length but a wrong check digit. |
| `CATALOGUE_NAME_DIFFERS`, `CATALOGUE_BRAND_DIFFERS`, `CATALOGUE_PACK_SIZE_DIFFERS` | The public list disagrees with the item. |
| `NOT_IN_CATALOGUE`, `NAME_CANNOT_BE_COMPARED`, `CATALOGUE_UNAVAILABLE` | Nothing can check the choice. Show the item name large. |
| `ITEM_HAS_ANOTHER_BARCODE` | The item already has a different confirmed barcode. |
| `REPLACES_A_LINK`, `RESOLVES_CONFLICT`, `LINK_WAS_REMOVED`, `SHOP_LABEL_ONLY` | What saving would change. |
| `ITEM_NOT_AVAILABLE` | The linked item is deleted or inactive. |

| Error code | What to do |
| --- | --- |
| `STALE`, `MAPPING_CHANGED` | Scan again. |
| `CHECK_FIRST` | `missing` lists the unticked checks. |
| `DIGITS_DO_NOT_MATCH` | Nothing was saved. Compare with the packet. |
| `CHOOSE_A_PRODUCT`, `NOT_USABLE`, `ITEM_NOT_AVAILABLE`, `ALREADY_LINKED`, `ALREADY_USED` | Nothing was done. Tell the person. |
| `NOT_ALLOWED` | Only someone who may correct links can do this. |
| `STORAGE_FAILED` | Nothing is known to be saved. Do not show "unknown product". Trying again cannot save twice. |
| `NO_BARCODE_ACCEPTED` | The camera accepted nothing. |

## Storage and sync: what we need from your ledger

Give `ScanSession` a `store` with these methods. [store.js](../backend/products/store.js) has a working memory and IndexedDB version.

| Method | Must do |
| --- | --- |
| `eventsFor(shopId, key)` | All link events of one barcode in one shop. |
| `eventsOfProduct(shopId, productId)` | All link events that name this product. |
| `append(event, { expectHeads })` | In one transaction: ignore an identical repeat, refuse a reused id, refuse if the open events are no longer `expectHeads`. |
| `product(shopId, productId)` | `{ productId, name, brand, variant, packSize, packUnit, active }` or `null`. |

A link event looks like this. `parents` names the events it replaces.

```json
{
  "createdAt": "2026-12-25T00:00:00Z",
  "eventId": "fictional-shop-8",
  "type": "LINK",
  "productId": "red-bull",
  "variantId": null,
  "product": {
    "name": "Red Bull",
    "brand": "Red Bull",
    "variant": null,
    "packSize": 250,
    "packUnit": "ml"
  },
  "source": "person",
  "verificationStatus": "confirmed",
  "checked": [],
  "shopId": "fictional-shop",
  "key": "gtin:00000090162602",
  "parents": [],
  "rawBarcode": "90162602",
  "barcodeFormat": "EAN8",
  "confirmedBy": "tester",
  "deviceId": "fictional-shop-phone"
}
```

**The one rule that matters for sync:** send and keep every event, and never let the later one win. Two phones that link one barcode differently then leave two open events, and the scan shows `CONFLICT` until someone settles it. The old `BARCODE_SET` entry silently kept only one.

Spreadsheet barcodes: use `importEvent()`. They stay suggestions until a person confirms one, and they never replace a link.

## Who does what

| Piyush: scanner | Teammate: app |
| --- | --- |
| Camera, barcode reading, checks | Screens, wording, roles |
| Lookup, suggestions, warnings, conflicts | Stock, bills, prices, duplicates in money |
| Rules for saving and correcting links | Storing and syncing link events, login |

## Three questions

1. Can your ledger store and sync link events as above, keeping both when two phones disagree?
2. Do your products have a variant and a pack size, or is each flavour and size its own product?
3. Who may replace or remove a link: only the owner, or helpers too?
