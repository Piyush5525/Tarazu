# Phone test plan: scanner, bills, reports and Tara in the app

**Status: not done yet.** So far the app was tested only on a laptop, with a drawn barcode as the camera. This test shows whether it works in your hand, with packets and questions it has never met.

| | |
| --- | --- |
| Who | Two people are best: one holds the phone, one writes. One person can do it, more slowly |
| How long | About 2 hours. You can stop after Part 4 and go on later the same day |
| Phone | One Android phone with Chrome, for example the iQOO. Repeat Parts 2 to 4 on the realme another day |
| Data | Practice only. Use made-up customer names. Never enter a real bill or customer |

## Three rules

1. **Never leave out or repeat a scan or a question because of its result.** A miss is a result too. If something disturbed you, write down why before you look at the screen.
2. **Write the truth on paper first,** from the packet or from your own adding up. Look at the app after that.
3. **Do not change the app during the test.** Note a fault and go on. Stop only for the faults in the next box.

> **Stop the test and take a screenshot if:**
> - the app shows digits or an item that are not the packet in your hand, as if it were sure
> - something is on the bill or in stock although nobody pressed Yes or Save
> - a saved bill or saved stock is gone
> - a helper can see cost or profit

## What counts as a pass

Fixed before the test. If you want other limits, change them now, not after you see the results.

| Part | Pass | Fail |
| --- | --- | --- |
| Wrong digits or wrong item shown as sure, all scans | 0 | 1 or more |
| Added or saved without a Yes | 0 | 1 or more |
| One packet, normal light, 30 scans | card within 10 seconds in at least 28 | fewer |
| One packet, difficult, 30 scans | card within 10 seconds in at least 22 | fewer |
| Two packets in view, 20 scans | no card for a single packet, 20 of 20 | 1 or more |
| Totals of the shop day against your paper | every figure the same | any difference |
| Helper sees cost or profit | never | once |
| Tara, 24 new questions: wrong answer given as a fact | 0 | 1 or more |
| Tara, 24 new questions: right at the first try | at least 18 | fewer |

Even a full pass proves little beyond these packets. With 0 wrong in 60 scans, the true rate could still be as high as about 1 in 20. A pass means "good enough for a longer trial", not "ready for a real shop".

## Part 0: the day before (30 minutes)

**Packets.** Choose 15 products and write them on Sheet A with all printed digits, the first and last one too.

- Do **not** use Red Bull, Tedhe Medhe, Monster, Pepsi, Lay's or Salted Peanuts. The scanner was built and tested with them.
- Take at least 3 cans or bottles, 3 shiny packets, 2 with a small barcode, and 2 of the same product in different sizes or flavours.
- At least 5 should be local products that a public list may not know.

**Questions.** Write 24 questions on Sheet D: 8 in English, 8 in Hindi, 8 in Hinglish.

- Use your own words, or better, ask a shopkeeper how they would say it. Do not copy questions from the Tarazu documents, and do not try them in the app first.
- Do not show them to whoever works on Tara, me included, until the test is over.
- Spread them over these subjects: sales, cash and UPI, udhaar, what is left, what is low, dates, best sellers, returns, profit, the names of two of your own products, and the list of today's bills. Make 2 of them orders to change something, and 2 about something outside the shop.

## Part 1: connect (10 minutes)

1. Unlock the phone and connect it with the USB cable. If it asks **Allow USB debugging?**, tap **Allow**.
2. On the laptop open PowerShell and start the app. Leave this window open.
   ```powershell
   cd shop-app
   npm.cmd start
   ```
3. Open a second PowerShell window.
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:8080 tcp:8080
   ```
   The first command must show your phone with the word `device`. The second prints `8080`. If the phone is missing or `unauthorized`, unplug the cable, plug it in and repeat.
4. On the phone open Chrome and go to **http://localhost:8080**. Always use exactly this address: the shop book belongs to it.
5. Log in with any made-up name and password, and press **Open my shop**.
6. The shop must be **empty**. The phone now starts with the shop book of the computer, so for this test start the app with a new folder: `$env:TARAZU_DATA = "$HOME\tarazu-phone-test"; npm.cmd start`. If it is not, write down what is in it and tell me before going on. Do not clear the browser's data.
7. Write down the phone model, the Chrome version (Chrome menu, Settings, About Chrome), the place and the light.

Keep the cable connected during the whole test. The page comes through it.

## Part 2: put 15 products into stock (30 minutes)

Open **Scan**, choose **Add stock**, and turn on the camera. For each product:

1. Hold the packet about 20 cm away with the whole barcode in the frame. Hold still until a card appears.
2. Compare the digits on the card with Sheet A, every digit. Write down the result.
3. Press **It is a new product**. Type the name with its size. If a public name is offered, write down whether it is right, then use it or type your own.
4. Fill in the MRP, the date and what kind of date it is, from the packet. As quantity use **10**. Write a purchase cost for 10 products and leave it empty for 5.
5. Press **Save to stock**. At **Remember this barcode?** compare again, tick the boxes and press **Yes, remember it**.

Fill in Sheet A as you go. At the end open **Stock**: 15 products with 10 each.

## Part 3: 60 scans, one packet at a time (25 minutes)

Choose **Sell**. Scan each product 4 times and press **Cancel** on every card, so that nothing goes on the bill.

- **Two normal scans:** good light, 20 cm, flat.
- **Two difficult scans:** choose one difficulty per product and write it down: slanted, half in shadow, 30 cm away, shiny with a lamp on it, or a crumpled packet.

Go through all 15 products once, then start again from the first. So you never scan the same product twice in a row. Between two scans take the packet away until the screen says **Hold one packet inside the frame**.

Count 10 seconds from the moment you hold it still. For each scan write one letter on Sheet B:

| Letter | Meaning |
| --- | --- |
| **R** | right item within 10 seconds |
| **M** | miss: no card in 10 seconds |
| **2** | it says that two barcodes are in view, although there is one |
| **W** | wrong digits or wrong item. **Stop** |

At the end the bill must be empty.

## Part 4: two packets at once (10 minutes, 20 scans)

Hold two different products side by side, both barcodes towards the camera, for 10 seconds. Use 10 different pairs, twice each. Press **Scan again** after each refusal.

- Good: **Show one packet**, or no card at all.
- Not good: a card for one of the two. Write down the pair and press **Cancel**.

Write only the count on Sheet B.

*You can stop here and go on later the same day. The shop book stays on the phone.*

## Part 5: one shop day (20 minutes)

Do these steps in order. Write each one on Sheet C **with your own total** before you press the last button. Use the scanner for bills 1 to 4 and **New bill** for the others.

1. Bill 1: two of one product, one of another. **Cash**.
2. Bill 2: three different products. **UPI**.
3. Bill 3: one product. On the card press **It is a different item**, then choose the right product yourself. **Cash**. At **Remember this barcode?** press **No, only this time**.
4. Bill 4: scan a product and add it, then press **Wrong item?** and take it off this bill only. Add two other products. **UPI**.
5. Bill 5: two products on **Udhaar** for "Test Customer One".
6. Bill 6: one product on **Udhaar** for "Test Customer Two".
7. Test Customer One pays back ₹50 in cash (**More**, **Udhaar**). If bill 5 is less than ₹50, use a smaller amount.
8. From bill 1, one packet comes back, can be sold again, and you return cash.
9. Bill 7 is a mistake: sell one product for cash, then cancel the bill.
10. One packet of a product is damaged: open it in **Stock**, press **Correct stock** and take it off.

Now add up on paper: net sales, cash that stayed, UPI, udhaar still due from each customer, number of bills, and what is left of three products. **Then** open **Reports** and **Stock** and compare. Also check one bill line by line.

Last, close the Chrome tab completely, open http://localhost:8080 again and compare the net sales once more.

## Part 6: Tara, 24 questions (25 minutes)

First write the right answer next to each question on Sheet D, from your own paper. If the shop cannot know it, write "should say it does not know".

Open Tara and type each question **once**, exactly as written. Give it one letter:

| Letter | Meaning |
| --- | --- |
| **R** | right, also a correct "I do not know" or a refusal to change something |
| **Q** | she asked back or offered choices, although the question was clear |
| **N** | she did not answer, although the shop knows it |
| **W** | wrong, or the answer to a different question. Copy her answer word for word |

One known fault: "which bills today", asked right after a question about dates, got an answer about dates. Ask your question about today's bills once right after a date question.

After the last question, check in **Reports** that no figure has changed.

## Part 7: helper view (5 minutes)

1. Open **More**, **My account** and switch **Test view** to **Helper**.
2. Look at Reports, Analytics, two bills and two products. There must be no cost, no profit and no way to save or print the report.
3. Open a bill: there must be no button to cancel it.
4. Scan a known product: there must be no button to take the barcode off it.
5. Ask Tara for the profit in three different ways of your own. She must refuse each time.
6. Switch back to **Owner**.

## Part 8: voice, only a look (5 minutes)

Press Tara's microphone once and write down exactly what she says. If she offers a download, you do not need it for this test. If she listens, ask three questions. The words must wait in the box until **you** press Send. Write down how many of the three were heard correctly.

## Part 9: finish

1. Photograph the paper sheets and keep them private. Leave the shop book on the phone, so a fault can be looked at.
2. In the second PowerShell window:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse --remove tcp:8080
   ```
3. Press **Ctrl+C** in the first window.
4. Send the counts, the stop faults with screenshots, and every W word for word. Real names, phone numbers and shop bills must not be in them.

---

## Sheet A: products

| No. | Product and size | Printed digits | Kind (can, shiny, small, …) | Digits on card right? | Public name: right, wrong, none | Cost written? |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |
| 6 | | | | | | |
| 7 | | | | | | |
| 8 | | | | | | |
| 9 | | | | | | |
| 10 | | | | | | |
| 11 | | | | | | |
| 12 | | | | | | |
| 13 | | | | | | |
| 14 | | | | | | |
| 15 | | | | | | |

## Sheet B: scans

Letters: R right, M miss, 2 "two barcodes" for one packet, W wrong.

| No. | Normal 1 | Normal 2 | Which difficulty | Difficult 1 | Difficult 2 |
| --- | --- | --- | --- | --- | --- |
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | | | | | |
| 6 | | | | | |
| 7 | | | | | |
| 8 | | | | | |
| 9 | | | | | |
| 10 | | | | | |
| 11 | | | | | |
| 12 | | | | | |
| 13 | | | | | |
| 14 | | | | | |
| 15 | | | | | |

Two packets: ____ of 20 gave no card. Pairs that gave a card: ____________

## Sheet C: the shop day

| Step | Products and number | My total ₹ | Cash, UPI or udhaar | App says ₹ |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| 6 | | | | |
| 7 | | | | |
| 8 | | | | |
| 9 | | | | |
| 10 | | | | |

| | My paper | App | After closing and opening again |
| --- | --- | --- | --- |
| Net sales | | | |
| Cash that stayed | | | |
| UPI | | | |
| Test Customer One owes | | | |
| Test Customer Two owes | | | |
| Bills, without the cancelled one | | | |
| Left of product ____ | | | |
| Left of product ____ | | | |
| Left of product ____ | | | |

"Cash that stayed" is cash bills, plus udhaar paid back in cash, minus cash returned.

## Sheet D: questions for Tara

| No. | Language | My question, exactly as typed | Right answer, from my paper | Letter | Her answer, if W |
| --- | --- | --- | --- | --- | --- |
| 1 | English | | | | |
| 2 | English | | | | |
| 3 | English | | | | |
| 4 | English | | | | |
| 5 | English | | | | |
| 6 | English | | | | |
| 7 | English | | | | |
| 8 | English | | | | |
| 9 | Hindi | | | | |
| 10 | Hindi | | | | |
| 11 | Hindi | | | | |
| 12 | Hindi | | | | |
| 13 | Hindi | | | | |
| 14 | Hindi | | | | |
| 15 | Hindi | | | | |
| 16 | Hindi | | | | |
| 17 | Hinglish | | | | |
| 18 | Hinglish | | | | |
| 19 | Hinglish | | | | |
| 20 | Hinglish | | | | |
| 21 | Hinglish | | | | |
| 22 | Hinglish | | | | |
| 23 | Hinglish | | | | |
| 24 | Hinglish | | | | |

## Result

| Part | Result | Pass or fail |
| --- | --- | --- |
| Wrong digits or items | ____ of ____ scans | |
| Added without a Yes | ____ | |
| Normal scans | ____ of 30 | |
| Difficult scans | ____ of 30 | |
| Two packets refused | ____ of 20 | |
| Shop day totals | ____ differences | |
| Helper sees cost or profit | ____ times | |
| Tara wrong | ____ of 24 | |
| Tara right at the first try | ____ of 24 | |

Phone and Chrome version: ____________ Date and place: ____________

**Not covered by this test:** the label reader, order suggestions, sharing between phones, backup, a real login, "Hello Tara", printing, and use without the cable.
