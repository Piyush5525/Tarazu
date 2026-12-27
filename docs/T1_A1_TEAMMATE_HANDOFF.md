# Connecting Tara and the reports to the app

For the developer of the app's ledger and screens. Tara and the reports run today on made-up shops only. To use real records, the app needs to supply one object with two read calls. Nothing in `backend/shop`, `backend/forecast` or `backend/tara` can write.

## What to write: `ShopReadAdapter`

Types and field notes: [backend/shop/contract.d.ts](../backend/shop/contract.d.ts), `tarazu.shop-read/1`. Working example: `PracticeAdapter` in [practice.js](../backend/shop/practice.js).

```js
import { ShopReader } from "./backend/shop/contract.js";
import { report } from "./backend/shop/reports.js";
import { Outlook } from "./backend/forecast/outlook.js";
import { Tara } from "./backend/tara/tara.js";

const adapter = {
  viewer: async (shopId) => ({ id, role: "owner" }),   // from your login; or "helper", with changes
  read: async (shopId) => snapshot,                    // tarazu.shop-read/1
};
const reader = new ShopReader(adapter);                // checks the data, removes what this person may not see

const tara = new Tara({ reader, shopId, model, lang: "auto" });
const a = await tara.ask("Aaj kitni sale hui?");       // { kind, text, lines, notes, figures, options, report }
await tara.choose(a.options[0]);                       // a tapped choice
tara.reset({ shopId: other });                         // on every shop or login change

const { ok, view } = await reader.open(shopId);
if (ok) report(view, new Outlook(view, model), "week", "this");
```

`model` is the JSON file from the training run. Pass `null` and everything works except estimates. Run this in a worker, as [frontend/shop/brain.js](../frontend/shop/brain.js) does.

## Smallest working example, and a check for yours

[example-adapter.mjs](../backend/shop/example-adapter.mjs) is complete:

```js
export async function openShop({ fixture, person }) {
  return {
    viewer: async (shopId) => (shopId === fixture.shop.id ? person : null),
    read: async () => structuredClone(fixture),
  };
}
```

To check your real adapter, export the same function from a file in your app:

1. `fixture` is a fictional shop in `tarazu.shop-read/1`, with ten products and about 40 entries. Put it into an **empty test ledger** with your app's own calls. Never use a real shop.
2. Set the test clock to `now`, which is 26 December 2026, 20:00 in India.
3. Sign in `person`: `{ id, role, changes }`, or `null` for nobody.
4. Return your adapter. If your app makes its own shop id, add `shopId` to it. Product ids may differ; names must stay.

```powershell
node tools/check-adapter.mjs path\to\your-file.mjs
```

It makes 101 checks and prints what it got and what it wanted. The answers were worked out by hand and are in `EXPECTED` in [checked-shop.js](../backend/shop/checked-shop.js):

| | Expected |
| --- | --- |
| Today | goods sold ₹300, returned ₹20, net ₹280, cash ₹80 in and ₹20 back, UPI ₹150, on credit ₹100, old dues paid back ₹30 |
| This week | net ₹780, known profit ₹129, sales without a cost ₹60 |
| Dues | ₹140 in total: ₹40 and ₹100 |
| Stock | juice and butter are past their date, so none of them can be sold |
| Records | 3 December has none; the helper's phone was last seen at 14:30, and both must be said |
| Helper | no cost, profit or export; without the dues right, no customer either |
| Nobody signed in, or another shop | refused |

UPI ₹150 and cash include old dues paid back. They are money received, not sales.

Tara and the reports get their records from one `ShopReader`. Give both the same one. Each question opens the shop again and checks the person again, so a question asked later can hold newer sales than a report already on the screen.

**The check has run only on the example, not on your app.**

## From the earlier ledger's events

Taken from reading `shared/core/ledger/types.ts` of the earlier app. **Not run against that app.** Check it against your current code.

| Your event | Fact | Note |
| --- | --- | --- |
| `SALE` | `sale` | `amountPaise` is the line before discount. `paidPaise` goes to `payments` with `pay.method`; without `pay`, use `unknown`. The rest of the bill is `creditPaise` |
| `REVERSAL` with `refund` | `return` | Keep the original sale. Leave out the replacement bill (`keptSaleOpId`), or the kept goods count twice. Ask `refundVia(ev)` for cash or UPI |
| `REVERSAL` without `refund` | `cancel` | |
| `PAYMENT` | `repayment` | |
| `CREDIT_GIVEN` | `credit` | |
| `STOCK_IN` | `receipt` | |
| `STOCK_ADJUST` `expired`, `damaged`, `write_off` | `adjust` `expired`, `damaged`, `lost` | |
| `STOCK_ADJUST` `return` | none | Already in the return, as `restocked: true` |
| `STOCK_COUNT` | `adjust` `count` | The difference it made |
| your projection | `stock`, `batches`, `dues` | Values now. Tara does not rebuild them |

Checks made when the data is read: paid and credit must add up to the bill, and refunds must add up to the returned goods. Every product must be in the list, and amounts are whole paise. If one fails, no figure is shown and `problems` says which.

## Easy to get wrong

- **Unknown is `null`, not 0.** This holds for cost, stock and delivery days.
- **Ids must be stable.** The same id twice counts once. The same id with different content is reported.
- **`sync`**: fill in `devices` and `gaps`, or Tara cannot say that a helper's sales are missing.
- **Ordering** needs `leadDays` and `caseSize` per product. The earlier ledger has no delivery time, so without a new field there is no suggestion.
- **Export**: `rightsOf` gives helpers no export, cost or profit, unless `changes` says so.

## Decisions for you and Piyush

1. On which day does a return count? Here: the day the goods came back. The earlier app put it on the day of the bill, so its past totals can differ.
2. Which cost does a sale carry? Here: whatever cost you supply per line. The earlier app used an average.
3. Does the shop's day end at midnight? `dayStartMinutes` can move it.
4. Where will owners enter a product's delivery days and carton size?

## Files and commands

| | |
| --- | --- |
| Build both labs | `npm.cmd run build:labs` |
| Browser check | `npm.cmd run check:labs` |
| Check an adapter | `node tools/check-adapter.mjs <file>` |
| Unit tests | `node --test test/a1-figures.test.mjs test/a1-adapter.test.mjs test/t1-tara.test.mjs test/t1-unsold.test.mjs test/t1-voice.test.mjs` |
| Score typed questions | `node tools/score-tara.mjs test/t1-questions/third.mjs` |

[Tara](T1_TARA_IMPLEMENTATION.md) · [Reports and orders](A1_REPORTS_AND_REORDER.md) · [Training](A1_TRAINING_AND_EVALUATION.md)
