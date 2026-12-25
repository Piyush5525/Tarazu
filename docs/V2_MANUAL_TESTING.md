# V2 phone test

You need the laptop, one Android phone with Chrome, a USB cable, a Tedhe Medhe packet, a Red Bull can and any third packet. It takes about 20 minutes. The shops in the test are practice shops; no real stock or bill is touched.

## Part 1: connect

1. On the laptop open Antigravity, then **Terminal → New Terminal**.
2. Type `npm.cmd test` and press Enter. Expected: `pass 74` and `fail 0`.
3. Type `npm.cmd start` and press Enter. Expected: `Tarazu lab  http://127.0.0.1:4173`. Leave this terminal open. If it says `EADDRINUSE`, the lab is already running, which is fine.
4. Connect the phone with the USB cable and unlock it. If it asks **Allow USB debugging?**, tap **Allow**.
5. Open a second terminal with the **+** button. Paste this line and press Enter:
   `& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:4173 tcp:4173`
   Expected: `4173`. If it says `no devices`, unplug the cable, plug it in again and repeat.
6. On the phone open Chrome and go to `http://127.0.0.1:4173/`. Wait 10 seconds, close that tab, open a new tab and go to the same address again. This loads the new version.
7. Wait until the top says **Local cache ready**.
8. Tap **Open camera** and allow the camera.
9. Scroll down and tick **Product lookup (V2 test)**. Expected: **Public list: 22008 products**.
10. Leave **Printed digits** empty and **Condition** on **Normal**.

How to scan, each time: hold one packet about 20 to 25 cm away with the whole barcode visible and some space around it. Tap **Start 2-second attempt** and hold still. If it says no barcode was accepted, scan again and note it as a no-read.

## Part 2: Red Bull

11. Scan the Red Bull can. Expected: **Suggestion only, not confirmed**, digits `90162602`, name **Red Bull Energy Drink**, pack 250 ml. There must be no "Yes" button.
12. Tap **Choose the item**, pick **Red Bull Energy Drink · 250 ml** and tap **Save this link for next time…**
13. Compare the big digits with the can. Tap **Save link permanently**. Expected: **Link saved**.
14. Scan the can again. Expected: **Linked in this shop**, Red Bull.
15. Tap **Yes, use for this scan**. Expected: **Given to the app for this scan only**.

## Part 3: Tedhe Medhe, and the old mistake on purpose

16. Scan Tedhe Medhe. Expected: **Not known** and digits `8909081007224`. **It must not say Red Bull.** If it does, stop, take a screenshot and tell me.
17. Tap **Choose the item**, pick **Red Bull Energy Drink** (wrong on purpose) and tap **Save this link for next time…** Expected: two yellow warnings.
18. Do not tick anything. Tap **Save link permanently**. Expected: **Tick every check first**.
19. Tick both boxes and tap **Save link permanently**. Expected: **Link saved**.
20. Scan Tedhe Medhe again. Expected: it now opens Red Bull. This is the old fault, made on purpose.
21. Tap **Wrong item?** and then **OK**. Expected: **Link taken off**.
22. Tap **Choose the item**, pick **Tedhe Medhe** and tap **Save this link for next time…** Tick both boxes and tap **Save link permanently**. Expected: **Link saved**.
23. Scan Tedhe Medhe again. Expected: **Linked in this shop**, Tedhe Medhe.

## Part 4: shops, two phones, two packets

24. Change **Practice shop** to **practice-shop-B** and scan Tedhe Medhe. Expected: **Not known**.
25. Change it back to **practice-shop-A** and scan Tedhe Medhe. Expected: **Linked in this shop**.
26. Scroll down, tap **Test tools**, then **Pretend another phone linked this barcode to a different item**.
27. Scan Tedhe Medhe. Expected: **Conflict**, with two items listed and no "Yes" button.
28. Tap **Choose the item**, pick **Tedhe Medhe** and tap **Save this link for next time…** Tick both boxes and tap **Save link permanently**. Scan again. Expected: **Linked in this shop**.
29. Hold Tedhe Medhe and Red Bull side by side with both barcodes clear. Scan 5 times. Expected: **More than one barcode**, or no result. If it opens one product, count it: that is the known gap when one barcode is hard to read.

## Part 5: your own packet

30. Under **Test tools** type the name, brand, flavour and size of your third packet and tap **Add item to this practice shop**.
31. Scan that packet, link it as in steps 12 and 13, and scan it 3 more times. Expected: the right item each time.

## Part 6: speed on the phone

32. Under **Test tools** tap **Run lookup speed test (about 30 seconds)**. Keep the page open. It can take a few minutes on a slow phone. Write down the line that starts with **Lookup speed**.
33. Tap **Download V2 results**. Expected: a file `tarazu-attempts-v2.json` in Downloads. Do this before the next part, because reloading clears the results.

## Part 7: offline

34. Unplug the cable. Turn on **Airplane mode** and check that Wi-Fi is off.
35. Close the Chrome tab. Open a new one at `http://127.0.0.1:4173/`.
36. Tap **Open camera** and tick **Product lookup (V2 test)**. Expected: **Public list: 22008 products**.
37. Scan Tedhe Medhe and Red Bull. Expected: both **Linked in this shop**.
38. Turn off Airplane mode and connect the cable again.

## Tell me

- Which step numbers did not match.
- Step 16: what it said.
- Step 29: how many of 5 opened one product.
- Step 32: the speed line, and the phone model.
- That the phone is connected, so I can copy the results file.
