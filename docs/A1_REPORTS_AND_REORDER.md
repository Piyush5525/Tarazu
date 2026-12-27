# A1: reports and reorder suggestions

One set of figures: [backend/shop/figures.js](../backend/shop/figures.js) and [reports.js](../backend/shop/reports.js). Tara and both reports call the same functions, so they cannot disagree on the same records.

## How it is counted

| Figure | Calculation |
| --- | --- |
| Net sales | goods sold − discount − returns |
| Returns | on the day the goods came back |
| Cash, UPI | money in − money given back by the same way. Old dues paid back count here, never as sales |
| Dues | what customers owe now. One customer's advance does not reduce another's debt |
| Gross profit | net sales − buying cost, **only** for goods with a known cost. The rest is shown as "Sales without a buying cost" |
| Broken goods returned | money goes back, the cost stays |
| Cancelled bill | as if it never happened |
| Usable stock | on the shelf − kept aside − damaged − past its date |
| This week, this month | until now, compared with the same part of the one before |

A week starts on Monday. An unknown value is never shown as zero.

## What is in them

**Both:** sales, bills, discount, returns, cash and UPI, credit, dues, profit, best and slowest goods by number, money and profit, finished and low stock, dates within 7, 15 and 30 days, suggested orders, gaps in the records.
**Month only:** sales by day, goods unsold for 30 days, waste, too much stock, days without stock, cost of goods near their date, expected sales for 7, 15 and 30 days.

**Print** and **Save as file** are there only for people with the export right. A helper sees no cost and no profit, on screen or in a file.

## Suggested order

> Expected demand until the next order arrives: 30 packets. Extra reserve: 5. Usable stock: 12. Already ordered: 3. Needed: 20. Suggested order: 20 packets.

Then raised to full cartons and to the supplier's smallest order. Goods that spoil quickly are ordered only for as long as they keep. Stock that will expire first is not counted as useful. What was sold today is taken off today's demand.

No suggestion when the delivery time, the stock count or enough sales history is missing. Nothing is ever ordered.

## Checked by hand

| | Example shop | Paper-check shop, week 21–24 Dec | Month 1–24 Dec |
| --- | --- | --- | --- |
| Goods sold | ₹180 | ₹470 | ₹1,170 |
| Net sales | ₹160 | ₹430 | ₹1,130 |
| Known gross profit | ₹64 | ₹90 | ₹310 |
| Sales without a cost | none | ₹120 | ₹120 |
| Same part of the period before | – | ₹190 | ₹440 |

Example shop: 50 packets received, 9 sold at ₹20 each, 1 returned. That leaves 42 packets, cash ₹90 in and ₹20 back, UPI ₹60 and dues ₹30.
