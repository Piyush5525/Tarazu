# T1: how Tara works

Status: works in a local practice lab. Not connected to the app, not phone tested. [Results](T1_QUESTION_AND_VOICE_RESULTS.md) · [Hand-off](T1_A1_TEAMMATE_HANDOFF.md)

```
 typed text ──────────────┐
 microphone → words shown │   person edits, taps Ask
 for checking ────────────┤
                          ▼
              understand.js: words → small checked question
                 {metric:"sales", period:"today"}         ← optional online helper may
                          │                                  propose this shape, nothing else
              unclear? ───┴──→ one short question, with buttons
                          ▼
     ShopReader.open(shop) → checks the person → removes what they may not see
                          ▼
     figures.js / reports.js (recorded)    outlook.js (estimates)
                          ▼
     tara.js + say.js: sentence, figures, dates, limits of the records
                          ▼
              screen ──→ Listen button (stored voices only)
```

| File | What it does |
| --- | --- |
| [backend/tara/words.js](../backend/tara/words.js) | Known words in English, Hindi, Roman Hindi and some Bengali; spelling slips |
| [backend/tara/understand.js](../backend/tara/understand.js) | Text to a checked question, or a question back. `checkQuery` is the only gate |
| [backend/tara/tara.js](../backend/tara/tara.js) | `Tara` (one talk), `answer` (question to figures), `onlineHelper` |
| [backend/tara/say.js](../backend/tara/say.js) | Every sentence, in four languages |
| [backend/tara/voice.js](../backend/tara/voice.js) | Tap to talk, checks on heard words, spoken replies |
| [frontend/shop/](../frontend/shop/) | The two lab pages. The counting runs in a worker |

## Rules that hold

- **Tara cannot write.** There is no write call anywhere in `backend/shop`, `backend/forecast` or `backend/tara`. A request to change something is refused with the name of the right app screen.
- **No figure comes from a language model.** There is no language model. The optional online helper may only return a question of the allowed shape; anything else, or a reply after 4 seconds, is dropped. It was tested only with a test double. No service is configured.
- **An unknown word is never skipped silently.** Tara asks about it, and offers one button to answer without it. Goods the shop does not keep are not bent into similar words: *maida* is not *faida*.
- **Recorded and expected stay apart.** "kitni sale hogi ab tak?" is answered with "Ab tak ki actual sale, ya aaj ki expected total sale?". An estimate says that it is one.
- **Rights are checked for every question**, on fresh records. A helper's copy of the records has no cost in it, so no later step can leak one.
- **Short talk** ("And yesterday?" → "Only cash?") is kept for five minutes, for one person in one shop. The full dates are always shown. A reply that arrives after a shop or person change is dropped.
- Every answer says up to when the records go. When the phone is behind, it adds the last match with other phones and whose entries may be missing.

## Six things that are not the same

| Asked about | Tara answers with |
| --- | --- |
| Not sold, though it could be sold | goods without a sale that were in stock on at least 7 of 10 days |
| Slow | goods that did sell, but least |
| New | named apart: too new to judge |
| Not in the shop at that time | days with an empty shelf |
| Past its date, still in the shop | dates on the packs |
| Thrown away | only what someone wrote off |

A product can be in more than one. No sale is never called waste. Without a time, Tara takes the last 30 days and shows the dates. "Sad raha hai" (rotting) alone can mean unsold or thrown away, so she asks. Days on which only goods past their date were on the shelf are not counted as empty in the list of empty days.

## My own test

**Start my own test** switches to a shop with a fixed clock and [answers worked out by hand](../backend/shop/checked-shop.js). Under each answer the person marks it: correct, wrong, needless question or refused. Questions and marks stay in that browser until deleted. **Save my results** makes a CSV file on the phone. It holds no sound, and nothing is sent.

## Voice

**Voice on this phone** shows for each language whether listening works on the device, needs setting up, is not available or could not be checked, and whether a voice is stored. Looking downloads nothing. **Set up listening** first explains that Chrome will fetch a file from Google, whose size and licence Chrome does not tell. Only a second tap starts it. This is for a test phone; use in a shop still needs the licence review.


Tap **Speak**, talk, tap **Done speaking**. The words appear in the text box. Nothing is asked until **Ask** is tapped. Listening stops after 15 seconds. No sound is kept.

- **Words from speech:** Chrome's own recogniser, only when the browser promises to work on the device ([`processLocally`](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally)). Without that promise the microphone stays off and Tara says why. Sound is never sent to a server as a fallback. If Chrome first needs a language file, the lab says so and does not download it.
- **Spoken replies:** only voices stored on the device (`localService`). Otherwise the text stands alone.
- The earlier app's Hindi and Bengali speech packs are not used: their licence review is still open and the files are not on this computer. They can be fitted behind the same small interface: `available(lang)` and `listen(lang, on)` returning `stop()` and `cancel()`.

## Limits

- The word lists are hand-made. Unusual wording leads to a question back, sometimes to a wrong answer. See the results.
- Hindi and Bengali sentences have not been read by a native speaker. The Bengali screens are in English; only Tara's answers are in Bengali.
- One question at a time. "Sales and profit today" gives one of them.
- Why sales went up or down, supplier bills, tax and prices are not answered.
