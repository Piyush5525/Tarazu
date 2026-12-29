<a href="docs/media/banner-4k.webp"><img src="docs/media/banner.webp" width="100%" alt="A gold weighing scale on a kirana shop counter. One pan holds a red bahi khata and loose paper slips, the other a phone running Tarazu, and the phone outweighs the paper. Beside it stands the name Tarazu in gold letters."></a>

<h3 align="center">तराज़ू (tarazu) is the weighing scale on a shop counter.</h3>

<p align="center">This one weighs the old way of running a shop, a red ledger and loose slips,<br>against one phone that keeps the whole book.</p>

<p align="center">
<a href="#the-film"><img src="docs/media/cards/nav-film.webp" width="32%" alt="Film"></a>
<a href="#the-problem"><img src="docs/media/cards/nav-problem.webp" width="32%" alt="Problem"></a>
<a href="#how-it-works"><img src="docs/media/cards/nav-how.webp" width="32%" alt="How it works"></a>
<a href="#the-app"><img src="docs/media/cards/nav-app.webp" width="32%" alt="The app"></a>
<a href="#run-it"><img src="docs/media/cards/nav-run.webp" width="32%" alt="Run it"></a>
<a href="#where-it-stands"><img src="docs/media/cards/nav-stands.webp" width="32%" alt="Where it stands"></a>
</p>

## The film

<img src="docs/media/film-preview.webp" width="100%" alt="The Tarazu film, 30 seconds with captions. Slips pile up on the scale, a packet is scanned, the entry goes into the shop book, Tara answers questions, and the phone balances the paper.">

It plays here by itself: half a minute, with captions and no sound. **[Download it in Full HD](https://github.com/Piyush5525/Tarazu/raw/main/docs/media/tarazu-film.mp4)** (MP4, 10 MB).

## The problem

<a href="docs/media/problem-4k.webp"><img src="docs/media/problem.webp" width="100%" alt="Animation, seen from above: an open bahi khata on a shop desk at night, with chai, coins and a calculator that shows only question marks. Paper slips fall and cover it, asking: What sold today? Who owes me money? What is running out? What will expire? Did I make a profit?"></a>

A small shop sells hundreds of things a day, and most of it is kept in the owner's head, a notebook and scraps of paper. At closing time, simple questions have no sure answer.

<picture>
  <source media="(max-width: 640px)" srcset="docs/media/cards/closing-phone.webp">
  <img src="docs/media/cards/closing.webp" width="100%" alt="Five questions on paper slips, each with an arrow to how Tarazu answers it. The same words are in the table below.">
</picture>

<details>
<summary>Read this as a table</summary>

| The question | What happens today | With Tarazu |
| --- | --- | --- |
| What did I sell today? | Add up the slips and hope none is missing | Every bill is in the book as it is made |
| What is running out? | Look along the shelves | Each product has a count and a low mark |
| What will expire soon? | Found when a customer finds it | Each batch keeps its own date |
| Who owes me money? | Search the *udhaar* pages | One list, with the date each debt began |
| Did I make a profit? | A guess | Counted from what the goods cost, or shown as *not known* |

</details>

## How it works

<a href="docs/media/workflow-4k.webp"><img src="docs/media/workflow.webp" width="100%" alt="3D animation of five steps joined by a gold path: 1 Packet, 2 Scan, 3 You say yes, 4 Shop book, 5 Tara. A light travels along the path."></a>

1. **Packet.** Hold one packet up to the camera.
2. **Scan.** The barcode is read on the device. If two different codes are seen, nothing is chosen.
3. **You say yes.** The app names the product and waits. Nothing reaches the bill before a person agrees.
4. **Shop book.** Each sale, return and delivery is a new entry. Old entries are never changed.
5. **Tara.** She answers from that book, and cannot write to it.

### From one scan to one bill

```mermaid
flowchart TD
  A([Show a packet]) --> B[Read the barcode]
  B --> C{One clear code?}
  C -->|No, or two codes| D[Nothing is chosen. Try again]
  D --> A
  C -->|Yes| E{Confirmed for this shop before?}
  E -->|Yes| F[Is it this item?]
  E -->|No| G[A person picks the item]
  F --> H{A person says yes?}
  G --> H
  H -->|No| D
  H -->|Yes| I[Goes on the bill]
  I --> J{How is it paid?}
  J --> K[Cash]
  J --> L[UPI]
  J --> M[Udhaar, with a name]
  K & L & M --> N[(Saved in the shop book)]
  classDef gold fill:#ffc64f,stroke:#8a5a00,color:#1b1200
  classDef teal fill:#0f8f7f,stroke:#0b2a24,color:#ffffff
  class H,I gold
  class N teal
```

### How the parts fit together

```mermaid
flowchart TD
  subgraph device [Phone or computer]
    S[Scanner] --> UI[App screens]
    UI -->|adds entries| L[(Shop book)]
    L -->|read only| T[Tara]
    L -->|read only| R[Reports]
    T --> UI
    R --> UI
  end
  subgraph shop [Shop computer]
    B[(Shared copy of the book)]
  end
  L <-->|about every 5 seconds| B
  classDef gold fill:#ffc64f,stroke:#8a5a00,color:#1b1200
  classDef teal fill:#0f8f7f,stroke:#0b2a24,color:#ffffff
  class T,R gold
  class L,B teal
```

An entry is saved in the browser first and copied over after. If the shop computer does not answer, selling goes on and the entries follow later.

### Asking Tara

```mermaid
sequenceDiagram
  actor O as Owner
  participant T as Tara
  participant B as Shop book
  O->>T: आज कितनी बिक्री हुई?
  T->>B: Read today's entries
  B-->>T: Bills, returns, payments
  T-->>O: The net sale, and up to what time it was counted
  O->>T: Add 10 packets of noodles
  T-->>O: Refuses, and names the screen to use
```

## The app

<img src="docs/media/devices.webp" width="100%" alt="3D picture of a laptop and a phone showing the same shop in Tarazu.">

The pictures below are unedited captures of the running app, at desktop and phone size. The shop, its 1,521 bills, its customers and the packet are made up, and a drawn packet stands in for the camera.

### On a computer

| Overview | Analytics |
| --- | --- |
| <a href="docs/media/screens/pc-overview.webp"><img src="docs/media/screens/pc-overview.webp" alt="Overview on a computer: today's sale, bills, low stock and the last seven days"></a> | <a href="docs/media/screens/pc-analytics.webp"><img src="docs/media/screens/pc-analytics.webp" alt="Analytics on a computer: sales, bills and profit for December with a bar for each day"></a> |
| **Stock, with batches and dates** | **Sales calendar** |
| <a href="docs/media/screens/pc-stock.webp"><img src="docs/media/screens/pc-stock.webp" alt="Stock table with amount left, price, next expiry date and status"></a> | <a href="docs/media/screens/pc-sell.webp"><img src="docs/media/screens/pc-sell.webp" alt="Calendar of December with the sale of each day and the bills of the chosen day"></a> |
| **Scan and confirm** | **Tara** |
| <a href="docs/media/screens/pc-scan-bill.webp"><img src="docs/media/screens/pc-scan-bill.webp" alt="Scan screen: the packet is read and the app asks before adding it to the bill"></a> | <a href="docs/media/screens/pc-tara.webp"><img src="docs/media/screens/pc-tara.webp" alt="Tara answers how much was sold this week"></a> |

### On a phone

| Overview | Scan | Say yes | On the bill |
| --- | --- | --- | --- |
| <a href="docs/media/screens/phone-overview.webp"><img src="docs/media/screens/phone-overview.webp" alt="Overview on a phone"></a> | <a href="docs/media/screens/phone-scan-ask.webp"><img src="docs/media/screens/phone-scan-ask.webp" alt="The barcode is read and marked as not confirmed yet"></a> | <a href="docs/media/screens/phone-scan-bill.webp"><img src="docs/media/screens/phone-scan-bill.webp" alt="The app asks: Yes, add to the bill at 14 rupees"></a> | <a href="docs/media/screens/phone-scan-done.webp"><img src="docs/media/screens/phone-scan-done.webp" alt="The item is on the bill, with cash, UPI and udhaar"></a> |
| **Tara in Hinglish** | **Tara in Hindi** | **Stock** | **Dark theme** |
| <a href="docs/media/screens/phone-tara2.webp"><img src="docs/media/screens/phone-tara2.webp" alt="Tara answers aaj kitni sale hui in Hinglish"></a> | <a href="docs/media/screens/phone-tara3.webp"><img src="docs/media/screens/phone-tara3.webp" alt="Tara lists in Hindi what is running low"></a> | <a href="docs/media/screens/phone-stock.webp"><img src="docs/media/screens/phone-stock.webp" alt="Stock on a phone"></a> | <a href="docs/media/screens/phone-dark.webp"><img src="docs/media/screens/phone-dark.webp" alt="Overview on a phone in the dark theme"></a> |

## What it will not do

<picture>
  <source media="(max-width: 640px)" srcset="docs/media/cards/promises-phone.webp">
  <img src="docs/media/cards/promises.webp" width="100%" alt="Four promises. It never guesses: an unknown price, date, product or customer stays not known and is never shown as zero. It never adds by itself: a scan is only a suggestion until a person says yes. It never rewrites the past: a mistake gets a new entry, so the old one can still be seen. It never shows all to everyone: helpers sell and add stock, cost and profit are for the owner.">
</picture>

## Run it

You need [Node.js](https://nodejs.org) 22 or 24, Git and Chrome.

```sh
git clone https://github.com/Piyush5525/Tarazu.git
cd Tarazu
npm ci
npm run baseline
cd shop-app
npm run build:tara
npm start
```

Open **http://localhost:8080** and log in with any made-up name and password: there is no real login yet. On Windows, write `npm.cmd` in place of `npm`.

`npm run baseline` downloads seven pinned files from an earlier project, checks each one against a fixed hash, and runs the tests.

To use it on an Android phone over USB, turn on USB debugging, run `adb reverse tcp:8080 tcp:8080`, and open the same address in Chrome on the phone.

## Where it stands

This is a working prototype for practice data. **Do not run a real shop on it yet.**

| Works, tested on a laptop | Not finished |
| --- | --- |
| Stock with batches and dates, and Excel import | The phone test: short scans only so far |
| Bills, returns, udhaar and cancelled bills | A real login |
| Barcode scanning with a yes for every item | A backup outside the shop computer |
| Tara by typing, in English, Hindi and Hinglish | Tara by voice: her speech models are not in this repository |
| Weekly and monthly reports | Reading dates and MRP from labels: works on its own, not in the app |
| Several devices sharing one book | Spotting one sale that two phones both saved |

Tests on 29 December 2026, on a laptop:

| Part | Passed |
| --- | --- |
| Scanner, products, labels, Tara and reports | 265 of 265 |
| Shop book, screens and Tara in the app | 41 of 41 |
| Whole app in a browser | 43 of 43 |
| Scan screens in a browser | 36 of 36 |
| Shop book against its contract | 101 of 101 |
| Two devices sharing a book, in a browser | 16 of 16 |
| Shop computer's service | 8 of 8 |

These use made-up shops and a drawn barcode. They do not show how the app does with real packets, real light or a real shopkeeper's questions.

## Find your way around

| Folder | What is in it |
| --- | --- |
| [shop-app/](shop-app/) | The app: screens, shop book and the shop computer's service |
| [backend/](backend/) | The logic: scanner, products, labels, figures, forecasts and Tara |
| [frontend/](frontend/) | Test pages for the scanner, labels, Tara and reports |
| [test/](test/) and [tools/](tools/) | Tests, builds and checks |
| [docs/](docs/) | Notes, results and phone tests |

**To go further:** [run and test the app](shop-app/README.md) · [continue the app](shop-app/docs/HANDOVER.md) · [scanner and reports labs](docs/LABS.md) · [system order and test gates](docs/SYSTEMS.md) · [Tara](docs/T1_TARA_IMPLEMENTATION.md) · [reports and reorder](docs/A1_REPORTS_AND_REORDER.md)

## Credits and reuse

Barcode reading uses [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT). Suggested product names come from [Open Food Facts](https://world.openfoodfacts.org) under the ODbL. The packets and brands in the pictures are invented.

This repository has no general licence yet, so please ask before reusing its code.
