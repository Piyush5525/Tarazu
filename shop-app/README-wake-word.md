> **In this repository:** the code only. The models (`*.onnx`, `wake.json`) and the test clips (`backend/tests/sound/`) are kept out of Git, so the service and its tests do not run until you have those files. [docs/HANDOVER.md](docs/HANDOVER.md) lists them and where they go. Run the commands below in `shop-app/`.

# Tara for Tarazu: two wake phrases, and the same-entry rule

Tara opens for two phrases only. The listening happens on the shop's own computer or phone. To spot the phrases, no sound is saved or sent anywhere.

| You say | She replies | Then she listens in |
|---|---|---|
| Hello Tara | Hello, I am listening | English |
| Suno Tara | Namaste, I am responding | Hindi |

The folders match the Tarazu-Hackathon repo, so copy them in as they are.

| Folder | What it is |
|---|---|
| `Tarazu_ML/System_B/B4_Wake_Word/model` | The trained models and the listening code for the browser |
| `Tarazu_ML/System_B/B4_Wake_Word/V1` and `V2` | Everything used to train and test them |
| `backend/src/tara-wake.mjs` | The wake phrase service |
| `backend/src/same-entry.cjs` | The rule that finds one entry saved on two devices |
| `backend/tests` | Tests for both, with short computer-made clips |

## How she decides

1. A small model listens all the time.
2. When it thinks it heard a phrase, a second model checks the last 2.4 seconds. This one learned from 10,000 hours of real people.
3. She opens only if both agree on the same phrase.

## Run the backend

```
npm install onnxruntime-node@1.20.1
node backend/src/tara-wake.mjs
node --test backend/tests/tara-wake.test.mjs backend/tests/same-entry.test.mjs
```

It answers only on this computer, at `http://127.0.0.1:8787`.

| Address | Use |
|---|---|
| `GET /api/tara/wake` | Is it ready, and how well did it test |
| `POST /api/tara/wake/detect` | Send 16 kHz mono WAV, up to 20 seconds. Returns `{ heard, phrase, reply, language, score, at }` |
| `GET /api/tara/wake/wake.json` | Model file for phones that keep it offline. The other model files work the same way |

To use it inside the existing server, add this before your other routes:

```js
import { wakeHandler } from "./src/tara-wake.mjs";
if (await wakeHandler(req, res)) return;
```

The service has no login of its own. Keep it on this computer, or put it behind the app's own login before phones on the shop network use it.

## Same entry from two devices

`findSame(entries)` returns `[{ remove, keep }]`. It only decides. Your code should add a reversal event and keep the first record, never erase it.

- Same items, quantity, price and payment, from different devices.
- Sales within 2 minutes, stock within 30 minutes.
- The earliest entry stays. Two equal entries from one device are never touched.
- An entry with `kept: true` was put back by the owner and stays.
- The answer does not depend on the order in which phones sync.

Two customers can really buy the same thing within 2 minutes at two counters, so always offer "Put back".

## How well the wake phrases work

Tested on voices kept out of training. The sounds that should not open her include real people.

| Should open | Quiet | Noisy |
|---|---|---|
| Hello Tara, Hindi voices | 97.6% | 87.1% |
| Hello Tara, English voices | 96.5% | 92.4% |
| Suno Tara, Hindi voices | 100% | 87.1% |
| Suno Tara, English voices | 98.2% | 89.4% |

| Should stay shut | Opened wrongly |
|---|---|
| Real people speaking, 77 minutes | 0 |
| Shop talk, 20 minutes, computer-made | 0 |
| Everyday noises, 33 minutes | 0 |
| Phrases made to sound close, 900 clips | 39 (4.3%), mostly Hello Tarak, Hello Tarun and Hello Taj |

**What these numbers do not show.** Every "Hello Tara" and "Suno Tara" voice was computer-made, so a real shop will be harder. The real people spoke English words and sentences, not Hindi. The settings were picked from this same test, so the results are slightly hopeful. Record 20 to 30 real people in real shops, with permission, before relying on it.

## Train it again

`generate.py` makes the "Suno Tara" voices and the close phrases. `V1/generate.py` makes the "Hello Tara" voices, shop talk and ordinary sentences. Run both, then, in order: `features.py`, `second.py` (once for `test`, once for `train`), `train.py`, `finish.py` with `.3 .85 3`, `make_test.py`, `run_test.cjs`, `score.py`. Each file says what it needs in its first lines. Set `TARA_REAL` to the folder of real recordings.

## Before selling the app

`melspectrogram.onnx` and `embedding_model.onnx` come from the openWakeWord project. `speech_encoder.onnx` comes from the sherpa-onnx project. Some training voices were built from research recordings. Some of these allow free or research use only. Check each licence first. If one does not allow selling, train again without it.
