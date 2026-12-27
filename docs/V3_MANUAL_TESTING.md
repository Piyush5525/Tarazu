# V3 phone test

**Not done yet.** Everything measured so far ran on the laptop. This test takes 10 to 15 minutes.

You need: the laptop, the iQOO phone, its USB cable, the Red Bull can, the Tedhe Medhe packet and one more packet with a barcode. No real stock, bill or shop is touched.

The lab has two ways of reading. **Baseline** reads like V2, with the camera-frame fault fixed. **V3 test** is the new way for difficult packets. The question is whether the new way really misses less in your hand, and whether it feels slower.

## Part 1: connect (2 minutes)

1. Unlock the phone and connect it to the laptop with the USB cable. If the phone asks **Allow USB debugging?**, tap **Allow**.
2. On the laptop open Antigravity, then **Terminal → New Terminal**. The line should end with `E:\Project 2\Tarazu>`. If not, type `cd "E:\Project 2\Tarazu"` and press Enter.
3. Type `node tools/start-version.mjs V3` and press Enter. Expected: a line that starts with `V3  http://127.0.0.1:4183/` and ends with `phone link set for 1 phone(s)`. If it ends with `no phone connected`, press Ctrl+C, plug the cable in again and repeat this step. Leave the terminal open.
4. On the phone open Chrome, type `http://127.0.0.1:4183/` in the address bar and press Go. Expected heading: **Barcode check · V3**.
5. Wait until the top says **Local cache ready**.
6. Tap **Open camera** and allow the camera.

**How to scan, every time:** hold the packet about 20 cm away with the whole barcode in the picture. Tap **Start 2-second attempt** and hold still until a result appears. Do not repeat a scan because it failed: a miss is a result too.

## Part 2: easy packets (3 minutes, 12 scans)

7. In **Printed digits** type all digits printed under the Red Bull barcode: `90162602`. Leave **Condition** on **Normal**.
8. Set **Way of reading** to **Baseline: reads like V2**. Scan twice. Expected each time: `90162602 · match` and a time in ms.
9. Set **Way of reading** to **V3 test: difficult packets**. Scan twice. Expected: the same digits. The time may be a little longer.
10. Take the Tedhe Medhe packet. Change the digits to `8909081007224`. Scan twice with **V3 test**, then twice with **Baseline**.
11. Take the third packet. Type its printed digits, including the first and the last one. Scan twice with **Baseline**, then twice with **V3 test**.

If the page ever shows digits that are **not** on the packet, stop, take a photo of the screen, and note which packet it was.

## Part 3: difficult packets (4 minutes, 12 scans)

12. Set **Condition** to **Curved**, digits `90162602`. Hold the can about 30 cm away and slanted, so the barcode is small and a little in shadow. Scan 3 times with **Baseline**, then 3 times with **V3 test**. Hold it the same way for all six.
13. Set **Condition** to **Low light**, digits `8909081007224`. Hold the Tedhe Medhe packet so that a shadow falls across half of the barcode. Scan 3 times with **V3 test**, then 3 times with **Baseline**.

## Part 4: two packets (3 minutes, 10 scans)

14. Empty the **Printed digits** field. Set **Condition** to **Two packets**.
15. Hold the can and the packet next to each other, both barcodes towards the camera. Scan 5 times with **Baseline**, then 5 times with **V3 test**. Good: **No accepted code**. Not good: digits of one packet. Count how often that happens for each way of reading. It can happen in both; this problem is not solved.

## Part 5: product lookup and saving (2 minutes)

16. Tick **Product lookup (V2 test)** and wait for **Public list: 22008 products**. Set **Condition** to **Normal** and **Way of reading** to **V3 test**. Scan the can once. Expected: digits `90162602`, the words **Suggestion only, not confirmed**, and Red Bull Energy Drink. Do not save a link.
17. Tap **Download results**. Do this **before** reloading or closing the page. Expected: a file named `tarazu-attempts.json` in the phone's **Downloads**.
18. Tell me "V3 test done" with the phone still connected, and I will fetch the file. Also tell me: did V3 feel slower, and how many of the 5 two-packet scans opened one product in each way of reading?
19. When I have the file, press **Ctrl+C** in the terminal to stop the server.

If the page is blank or says **Reader unavailable**: close the tab, check that the terminal from step 3 is still running, and open the address again.

## Later: the full comparison, 360 scans for each way of reading

This is separate from the short test above and **has not been started**. 30 products × 2 phones (iQOO and realme) × 6 attempts = 360 for Baseline and 360 for V3 test, 720 in all. Plan about 3 hours. It can be split over several days.

- Choose 30 different products first and write down their printed digits. Include at least 5 cans or bottles, 5 shiny packets and 5 small barcodes. Do not use Red Bull, Tedhe Medhe or any other packet that was used while building V3.
- For each product and phone do 12 scans in a row in the same place and light. Odd products: Baseline, V3, Baseline, V3, and so on. Even products: V3, Baseline, V3, Baseline, and so on. So neither way always goes first.
- Always type the printed digits first. Never repeat or leave out a scan because of its result. If something disturbed a scan, write down the attempt number and the reason before looking at the result.
- Tap **Download results** after every 5 products and before anything is reloaded. Each attempt has its own id, so an attempt that is in two files is counted once.
- The short test, laptop runs and earlier phone tests do not count towards the 360.
- Compare correct, wrong and missed out of 360, and the middle and slowest-5% times. Every wrong number is looked at by hand before anything else is decided.
