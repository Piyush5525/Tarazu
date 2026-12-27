# Piyush’s systems • one checkpoint at a time

Start in the new repository. Keep the previous app and its deployment as reference only. For each step, first record a baseline, change one thing, then run automated checks, manually inspect a real case and retain evidence. Stop for Piyush’s review. If a check fails, fix and retest that step before expanding scope.

| Step | Your output | Manual check to close the step |
| --- | --- | --- |
| V1 • safety checks done, 30-product test pending | Offline camera and digit-check lab, GTIN rules and existing scan gate | Compare printed codes on two Android phones. Record failures and wrong digits separately. |
| V2 • current, ready for teammate integration review, physical validation incomplete | Shop mapping, catalogue suggestions and scan candidate schema | Reproduce the Tedhe Medhe vs Red Bull incident. Check printed digits, accepted code, saved mapping and variant separately. No guessed link. |
| V3 • short phone tests done, V3.2 against V3.1 on the iQOO pending | Camera tuning and decoding options | Replay the same source clips, then test actual motion, reflection and held packets. Compare median and p95 latency with V1. |
| V4 • tools only, nothing trained | Data and optional detector | Only train if failures are linked to localization. Separate product families, cameras and sessions for evaluation. Check high-risk mistakes on unseen packets before adoption. |
| V5 • separate experiment, no OCR on the phone | Label OCR and recognition of MRP, manufacturing, best-before, expiry and lot | Rotate a real packet, verify every printed field. Preserve month precision. Never guess purchase cost. |
| V6 • tests with a practice ledger only | Offline performance and scanner handoff | Receive 50 packets once, sell five, remove one from cart before confirmation. After restart expect 46 left and a four-unit bill. Verify UI latency, repeat scans and stale session cancellation. |
| T1 • [works in a practice lab](T1_TARA_IMPLEMENTATION.md), no phone or real-voice test | Online Tara questions in Hindi, English and Hinglish | Ask for today's actual sales, expected sales and incomplete sync. Check against independent arithmetic. No ledger writes. |
| A1 • [works in a practice lab](A1_REPORTS_AND_REORDER.md), trained on made-up shops only | Weekly and monthly stock, expiry, reorder and demand reports | Compare results with a fictional shop by hand. Show insufficient history and unknown cost honestly. |

**Teammate boundary:** app screens, scanner review, stock/Excel import, billing, local ledger, device sync and financial duplicate handling. Agree on the scan candidate and sample values before integration. A scanner read must never commit an entry.

**Test record:** system, commit, OS/browser/device, expected and observed result, attempts, failures, commands, manual evidence, decision. Keep results private outside Git by default. No score is a release claim until representative retail and device evaluation.
