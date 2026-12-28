# Tarazu shop app

The shop app, connected to the scanner, Tara and the reports in this repository. Practice data only: there is no real login, backup or sync between phones yet.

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

Open http://localhost:8080 in Chrome. Always use this address: the shop book is saved in the browser for this address only. On Windows write `npm.cmd` instead of `npm`.

## What is inside

| Path | What it does |
|---|---|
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
```

And in the repository folder: `node tools/check-adapter.mjs shop-app/tests/adapter-check.mjs`

The browser tests use a hidden Chrome window and a drawn barcode. They are not a phone test and say nothing about real packets or voice.

## Not here, and not done

- The "Hello Tara" code is here ([README-wake-word.md](README-wake-word.md)), but its models and recordings are not in Git, so calling her by voice does not work from this copy. Typing does.
- Order suggestions need the estimate file (`TARAZU_MODEL`). Without it Tara says that there are none.
- The phone test is not finished. The label reader is not connected.
