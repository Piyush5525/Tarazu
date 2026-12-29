# Tarazu shop app

The shop app, connected to the scanner, Tara and the reports in this repository. Practice data only: there is no real login yet.

## Start

In the repository folder, once:

```
npm ci
npm run baseline
```

Then in `shop-app/`, with no further install:

```
npm run build:tara
npm start
```

Open http://localhost:8080 in Chrome. `npm start` runs the backend, which serves the app too. Always use this address: each browser keeps its own copy of the shop book for this address. On Windows write `npm.cmd` instead of `npm`.

## How the two halves work together

- Every entry is saved in the browser first, then sent to the backend. If the backend is not running, selling goes on and the entries go over later.
- The backend keeps the book in `data/shop-1.jsonl` (not in Git) and gives each browser what the others saved, about every 5 seconds. A new browser starts with this book.
- If a browser already has the book of another shop, the two are not mixed. **More → Phones and backup** says so, and shows the state of the connection.
- The copy is on the same computer. For a real backup, copy the `data/` folder somewhere else.
- The backend answers only on this computer. A phone reaches it through the USB cable: `adb reverse tcp:8080 tcp:8080`. Do not open it to a network before there is a real login: it believes the browser about who is the owner.
- Two phones that save the same sale are both counted. Nothing removes one by itself yet.

| Setting | Use |
|---|---|
| `PORT` | Another port than 8080 |
| `TARAZU_DATA` | Another folder for the shop book, such as an empty one for a test |
| `TARA_EAR` | The folder with the "Hello Tara" browser files, if they are not in `frontend/ear/` |

## What is inside

| Path | What it does |
|---|---|
| `backend/src/server.mjs` | The backend: serves the app, `/api/book/sync` (`book.mjs`, `book-store.mjs`) and `/api/tara/wake` |
| `frontend/ledger/sync.mjs` | Keeps the browser's book and the backend's the same |
| `frontend/ledger/` | The shop book: entries are only added, never changed. The screens use `book.mjs`; Tara and the reports get a read-only adapter |
| `frontend/app.js`, `frontend/shop.js` | The screens and the shop rules |
| `frontend/tara.js` | Tara's window. Her answers come from the built `frontend/tara/brain.js` |
| `tools/app-tara.mjs`, `tools/customer-names.mjs` | What the app adds around `backend/tara/`: sizes inside product names, whole customer names, and corrected answers. `backend/` itself is not changed |
| `tools/build-tara.mjs` | Builds `frontend/tara/`, `frontend/scanner/` and `frontend/ledger/scanner-rules.js`. They are not in Git |
| `docs/PHONE_TEST_PLAN.md` | The phone test, with sheets to fill in |

## Tests

```
npm test
npm run test:ledger
npm run test:app
npm run test:backend
```

And in the repository folder: `node tools/check-adapter.mjs shop-app/tests/adapter-check.mjs`

The browser tests use a hidden Chrome window and a drawn barcode. They are not a phone test and say nothing about real packets or voice.

## Not here, and not done

- The "Hello Tara" code is here ([README-wake-word.md](README-wake-word.md)), but its models and recordings are not in Git, so calling her by voice needs those files (`TARA_EAR`). She listens by herself after login, once the browser has the microphone permission; the switch in her window stops her until the shop is opened again. Without the files typing does.
- Order suggestions need the estimate file (`TARAZU_MODEL`). Without it Tara says that there are none.
- The phone test is not finished. The label reader is not connected.
