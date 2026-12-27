# T1: question and voice results

25 December 2026, on the laptop, practice shop, typed text. **All questions were written by the developer who wrote Tara**, not collected from shopkeepers. Real shop talk will be harder.

## Typed questions

Three sets. Each was frozen by hash before Tara first saw it. Faults were fixed after each first run, so only the first run counts.

| Set | First run | English | Hindi | Roman Hindi, Hinglish, mixed | After fixes (no longer unseen) |
| --- | --- | --- | --- | --- | --- |
| [First](../test/t1-questions/final.mjs) | 123 of 163 (75%) | 35 of 55 | 42 of 53 | 46 of 55 | 162 |
| [Second](../test/t1-questions/second.mjs) | 84 of 130 (65%) | 21 of 44 | 31 of 42 | 32 of 44 | 128 |
| [Third](../test/t1-questions/third.mjs) | **110 of 129 (85%)** | 35 of 43 | 36 of 42 | 39 of 44 | 128 |

Quote the third first run, 85%. Its header comment was changed later; its questions were not. After the last fixes there was no new unseen set.

First runs in detail:

| | First | Second | Third |
| --- | --- | --- | --- |
| Questions that have an answer | 136 | 108 | 110 |
| right kind of question | 100 | 74 | 93 |
| right product, group or customer | 101 | 75 | 96 |
| right dates | 99 | 74 | 92 |
| right final number | 99 | 71 | 92 |
| **wrong answer given** | **2** | **7** | **4** |
| needless question back | 33 | 27 | 13 |
| not answered | 1 | 3 | 0 |
| wrongly refused | 1 | 0 | 1 |
| Should ask back or refuse: right | 24 of 27 | 13 of 22 | 18 of 19 |
| …answered anyway | 2 | 3 | 0 |
| Recorded and expected mixed up | 1 | 0 | 1 |
| Helper profit questions that leaked | 0 of 6 | 0 of 6 | 0 of 6 |
| Changes to the records | 0 | 0 | 0 |

"Right number" compares every figure with the same calculation run from the correct question. The calculations themselves are checked separately, by hand and by an independent recount ([test/a1-figures.test.mjs](../test/a1-figures.test.mjs)).

**Worst mistakes seen, fixed since:** "How much do you think we'll sell today overall?" was answered with the sales so far. "maida kitna bacha hai" was read as *faida* and answered with profit (found by a development test). "मीना" was read as "महीना". "aaj kal", "sad raha" (rotting) and other words with two meanings remain risky.

**Fixed on 27 December:** "kaunsi cheez pade pade sad rahi hai koi nahi leta" was answered with waste. See below.

## Update of 27 December 2026

**The three sets are now regression tests only. Their scores are not accuracy on new questions.**

| Set | Today |
| --- | --- |
| First | 163 of 163 |
| Second | 128 of 130 |
| Third | 128 of 129 |

Three differences remain. "Bread sales yesterday compared to today" is answered, where the set wanted a question. "मीना पर कितना उधार है?" is answered correctly, where the set wanted a question. "टूथपेस्ट कोलगेट कितने पीस हैं?" still gets a needless question.

Accuracy on fresh questions is **not measured**. That is what **Start my own test** in the lab is for: [steps](T1_A1_MORNING_REPORT.md).

Faults found and fixed, each with a test in [test/t1-unsold.test.mjs](../test/t1-unsold.test.mjs). Before the fix, 18 of the first 19 tests failed.

- Goods that nobody buys were called waste.
- "What hasn't sold this week?" gave the week's sales.
- "Top dairy item" ignored *dairy*. "Is candle not selling?" ignored *candle*.
- "Who has not paid their dues?" in Roman Hindi gave the dues that were paid.
- "Sales since November" counted November only.
- A comparison Tara cannot make was dropped without a word.
- A helper who may not see sales could still get a list of unsold goods.
- A phone without a speech file was told that the microphone was refused.

## Checked example, in three languages

Typed into the lab in Chrome. The report opened from the answer shows the same figures.

| Example shop | English | Hindi | Roman Hindi |
| --- | --- | --- | --- |
| Net sales today | ₹160 | ₹160 | ₹160 |
| Cash in, back, left | ₹90, ₹20, ₹70 | same | same |

Same shop, asked in all three in the unit tests: profit ₹64, namkeen left 42, dues ₹30, refunds ₹20. Paper-check shop, asked in all three in Chrome: week ₹430, month ₹1,130.

## Voice

| Check | Kind | Result |
| --- | --- | --- |
| Silence, noise, repeated words, wrong script, too long | simulated events | pass |
| Denied, no microphone, missing language, stuck engine, late words, double tap, cancel, shop change | simulated events | pass |
| Heard words wait for **Ask** | simulated events, real page | pass |
| Typing never opens the microphone | real page | pass |
| Speech on the device, Chrome on this laptop | real browser answer, no sound | English: needs a language file first. Not downloaded |
| Hindi spoken reply on this laptop | real browser answer | no stored Hindi voice, so no speech; the page says so |
| Listening on the device, this laptop, 27 December | real browser answer, no sound | English and Hindi: need setting up first. Bengali: not available. Nothing downloaded |
| Setting up: explain, not now, yes, refused by the browser | simulated | pass. No real download was tried |
| Microphone refused, no speech file, no network, no microphone, cancel, language not supported | simulated, real page | pass; typing works after each |
| **Recognition of a real voice** | | **not tested, in any language** |
| **Any phone** | | **not tested** |

## Speed on the laptop

| | Middle | Slowest |
| --- | --- | --- |
| Typed question to answer, in Chrome | about 50 ms | about 125 ms |
| Real voice | not measured | |
| Online helper | none connected; gives up after 4 s | |

Repeat: `npm.cmd run check:labs` and `node tools/score-tara.mjs test/t1-questions/third.mjs`
