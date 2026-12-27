# Tara and shop reports: test on the iQOO, 27 December 2026

Both labs use **made-up shops only**. They are not connected to the app. No phone and no real voice has been tested yet. Nothing was committed or published.

## Start

1. Connect the iQOO by USB, unlock it, and tap **Allow** if it asks about USB debugging.
2. On the laptop, open PowerShell and type:
   ```powershell
   cd "E:\Project 2\Tarazu"
   node tools/start-labs.mjs T1.1 A1.1
   ```
   Expect two lines with addresses, each ending with **phone link set for 1 phone(s)**. Leave the window open.

## Your own questions, about 15 minutes

3. In Chrome on the iQOO, open **http://127.0.0.1:4193/**. The yellow box says that this is a practice shop.
4. Tap **Start my own test**. The shop changes to **Checked test shop**. Its clock stands at Saturday 26 December 2026, 8 pm.
5. This shop sells biscuit, tea, milk, soap, candle, juice, butter, pickle, noodles and shampoo. Its customers are Asha and Ravi.
6. Type a question in your own words and tap **Ask**. Do not copy an example. Mix English, Hindi and Hinglish. Ask at least 20, about sales, stock, dues, profit, old goods and goods that do not sell.
7. Tap **Show the checked answers** and compare. Those answers were worked out by hand.
8. Under Tara's answer tap one button:
   - **Correct**: it answers your question, and the number and dates are right.
   - **Wrong**: a wrong number, a wrong date, or an answer to another question.
   - **Needless question**: Tara asked back although your question was clear.
   - **Refused**: Tara would not answer or did not understand.
9. Tap **Save my results**. A file named `tara-my-test-` and the date goes to the phone's **Downloads**. It holds your questions, the answers and your marks, no sound. Nothing is sent.
10. Tap **Stop the test**. Your results stay in the browser until you tap **Delete my results** twice.

## The fixed mistake, 1 minute

11. Set **Shop** to **Checked test shop (practice)** and ask `kaunsi cheez pade pade sad rahi hai koi nahi leta`. Expect **Test Candle** and **Test Butter**, with the dates 27 November to 26 December. Shampoo must be named as new, noodles as an empty shelf and juice as past its date. Nothing may be called waste.
12. Ask `is mahine kitna maal phenka`. Expect milk and soap, ₹130.
13. Ask `add 10 biscuit`. Tara must refuse.

## Voice, 3 minutes

14. At the bottom, tap **Voice on this phone**. For English, Hindi and Bengali, write down what stands after **Listening** and **Speaking**. Looking downloads nothing.
15. Do not tap **Set up listening** unless you want Chrome to fetch a speech file from Google. The page explains this first, and **Not now** closes it.
16. If a language says **Ready on this phone**: set **Language** to it and tap **Speak**. Allow the microphone. Ask a question, tap **Done speaking**, check the words, then tap **Ask**.

## Reports, 2 minutes

17. Open **http://127.0.0.1:4194/**. Set **Shop** to **Checked test shop (practice)**. The week must show ₹780. Tap **Month**: ₹1,670.
18. Set **Person** to **Helper**. No profit and no buying cost may appear.
19. In the PowerShell window press **Ctrl+C**.

## Start commands

Separate from the V1 to V6 command. Each one first checks that the kept copy is unchanged.

| Lab | Command | Address |
| --- | --- | --- |
| T1.2, Tara, 28 December. Typed on the iQOO, results not reviewed | `node tools/start-labs.mjs T1.2` | http://127.0.0.1:4201/ |
| T1.1, Tara, 27 December | `node tools/start-labs.mjs T1.1` | http://127.0.0.1:4193/ |
| A1.1, reports, 27 December | `node tools/start-labs.mjs A1.1` | http://127.0.0.1:4194/ |
| T1, Tara, 25 December | `node tools/start-labs.mjs T1` | http://127.0.0.1:4191/ |
| A1, reports, 25 December | `node tools/start-labs.mjs A1` | http://127.0.0.1:4192/ |
| Check all, start nothing | `node tools/start-labs.mjs --check T1 A1 T1.1 A1.1 T1.2` | none |

Kept source: T1 and A1 `aa1e8ebd095c48c01b8305936a6bf39c81318e29e80706f0ab6ea820b9567358`, T1.1 and A1.1 `a06de660113b98ada82b1e9d25a09124b366eda0511c66ec1998016f026d0c9c`, T1.2 `a6bc567736ec8ecd18aef92ebff462e87a73b9785a19db55b51aa8559f4172a4`, in `E:\Tarazu-versions`.

## Results

| Check | Passed | Failed |
| --- | --- | --- |
| Unit tests, scanner included | 212 | 0 |
| Labs in Chrome on the laptop | 95 | 0 |
| Scanner in Chrome | 42 | 0 |
| Scanner frames | 20 | 0 |
| Adapter check, on the example only | 101 | 0 |
| Kept versions V1, V2, V3, V5, T1, A1, T1.1, A1.1 | 8 | 0 |

Not done: any phone, any real voice, any real download of a speech file, the app's own ledger, real shop records, fresh questions.

- [Questions and voice](T1_QUESTION_AND_VOICE_RESULTS.md)
- [Forecast audit](A1_TRAINING_AND_EVALUATION.md)
- [What the app must supply, and a check for it](T1_A1_TEAMMATE_HANDOFF.md)

## Needs a decision or something from outside

- **A backup on another physical drive.** C:, D: and E: are one disk, so every copy so far is lost if it fails. Connect a USB stick or drive and name a folder on it.
- Permission to use real sales records, at least 8 weeks, to measure the estimates properly.
- Whether Chrome may fetch its speech files on the shop phone, and the licence review of the earlier Hindi and Bengali packs.
- A Hindi and a Bengali speaker to read Tara's sentences.
- Delivery days and carton size for each product, without which there is no order suggestion.
