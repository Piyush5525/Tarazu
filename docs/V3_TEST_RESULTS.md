# V3 test results

25 December 2026, Windows 11, Node 24.19, desktop Chrome. Built on commit `5d9db6a`.

**Status: one short phone test done, on the iQOO, 27 December 2026.** Single packets, 12 scans each: Baseline 9 right, V3 test 11 right, no wrong digits. Two packets together, 5 scans each: one was opened 1 time with Baseline and 2 times with V3 test. [V3.1 and V3.2](V31_SECOND_BARCODE.md) work on that fault. The sample is too small to show overall accuracy. Everything else on this page is simulated or replayed on the laptop.

## What changed

| Change | Applies to |
| --- | --- |
| One camera frame gives at most one vote | both ways of reading |
| Two different codes anywhere in one attempt: nothing is selected | both |
| Light, 2× zoom, picture size and camera choice, only where the camera offers them. Off or standard by default | both |
| Fuller results file. The 12 earlier fields are unchanged and come first | both |
| New way of reading for difficult packets: evens out the light in the picture, and accepts a number only if a second, different view shows the same number | **V3 test** mode only |

**Baseline** stays the default way of reading. The exact old V2 stays available on its own address.

## 1. One frame, two votes: reproduced and fixed

Test videos carry a printed number in every frame, so "the same frame" is known and not guessed.

- **Fault in V2:** a barcode visible in *one single frame* of a 4-second video was accepted in 4 of 4 attempts that contained the frame, at 15 fps. The votes came from the same frame, for example 30 and 30.
- **Cause:** V2 took a change of `video.currentTime` for a new frame. That clock also moves while the same picture stays on.
- **Fix:** the frame's own capture timestamp, checked before and after the picture is taken. It made no mistake in 8 test runs. The browser's count of shown frames did.
- **After the fix:** the single-frame barcode was never accepted, at 15 or 30 fps, in any run. A packet held still is still read.

| Same 480 readable scans | Correct | Wrong | Accepted with a frame counted twice | Middle / slowest-5% time at 15 fps | at 30 fps |
| --- | --- | --- | --- | --- | --- |
| V2 | 480 | 0 | 153 | 133 / 349 ms | 134 / 338 ms |
| With the fix only | 480 | 0 | 0 | 176 / 385 ms | 147 / 354 ms |

It is slower because it now waits for a real second frame, one every 67 ms at 15 fps. The times are without artificial slowdown. With the processor slowed 4× no frame was counted twice in V2 either, and the times were equal. On the fast iQOO at 30 fps the fault was therefore probably rare. That is not proven.

Browsers without frame timestamps skip one frame between two votes. Browsers that offer neither are refused with a message.

## 2. Before and after, same pictures

`tools/bench-scan.mjs` feeds the real lab page through a stand-in camera. Products and damage in the final set were not used while building. It ran once per setting, after the build was frozen. One run is 199 scenes with 12 generated products and the real Red Bull and Tedhe Medhe numbers. 152 scenes show one packet.

| Single packets, 152 attempts each | Right | Wrong | Missed | Middle | Slowest 5% |
| --- | --- | --- | --- | --- | --- |
| **Normal speed, 30 fps** V2 | 103 | 3 | 46 | 175 ms | 606 ms |
| V3 baseline | 98 | 0 | 54 | 185 ms | 562 ms |
| V3 test mode | **108** | 0 | 44 | 270 ms | 643 ms |
| **Normal speed, 15 fps** V2 | 104 | 3 | 45 | 177 ms | 539 ms |
| V3 baseline | 98 | 0 | 54 | 193 ms | 612 ms |
| V3 test mode | **110** | 0 | 42 | 280 ms | 732 ms |
| **Slowed 4×, 30 fps** V2 | 98 | 3 | 51 | 552 ms | 1331 ms |
| V3 baseline | 92 | 2 | 58 | 545 ms | 1282 ms |
| V3 test mode | **107** | 1 | 44 | 789 ms | 2163 ms |

After these runs one unused piece of background handling was removed from the lab. The first setting was then **repeated on the final build**: V2 101 right / 4 wrong / 47 missed, V3 baseline 96 / 0 / 56, V3 test mode 107 / 0 / 45. Middle and slowest-5% times: 161 / 534, 170 / 475 and 251 / 562 ms. It is the same set of pictures, so it shows that the result is stable, not that it holds for other packets.

**V3 baseline misses more than V2**, 54 instead of 46 in the first setting. Of the 8, 6 are packets swapped at the tap, where V2 was wrong or lucky and V3 refuses. The other 2 are one shaking and one glare scene.

All wrong results in this table are one situation: the packet is swapped at the very moment Start is tapped, and the camera still delivers pictures of the old packet. When the swap happened 0.2 s before the tap, no version was wrong.

| Your photos, replayed as a still picture | V2 | V3 baseline | V3 test mode |
| --- | --- | --- | --- |
| One packet, 43 photos: right / wrong / missed | 12 / 0 / 31 | 12 / 0 / 31 | **16 / 0 / 27** |
| of these, Red Bull on the iQOO, "Curved", 7 photos | 1 | 1 | **4** |
| Two packets, 35 photos: one product selected | 15 | 14 | 14 |

Most of these photos were kept *because* a scan had failed, so the share that is read says nothing about normal use. They show two main products. The idea for the new mode was chosen with these photos, so this table is not independent evidence. The generated final set is.

### Where the new mode helps and where it does not

| 12 attempts each, normal speed | V2 | V3 test mode |
| --- | --- | --- |
| Half in strong shadow | 1 | **11** |
| Small barcode | 8 | **10** |
| Slightly blurred | 1 | 2 |
| Pale blue on silver | 4 | 3 |
| Glare | 11 | **9, worse** |
| Clean | 12 | 11 |
| Clean, tilted, wrinkled, curved, shaking together (60) | 60 | 58 |

- **It costs time:** about 65 ms more on easy packets, about 210 ms more with the processor slowed 4×. The reason is the additional safety views.
- **Refused by mistake:** 6 to 8 of 152 single packets (5 to 7 in V3 baseline) were refused because the reader saw a second number that is not there. On your photos this did not happen. V2's rule waits one second and may then accept. With that rule, the build with only the frame fix accepted an invented number in one run: `0984076869238` instead of `8904656869238`. V3 refuses.
- With the processor slowed 4×, 6 of 107 results came later than 2 seconds. The time limit is checked before the safety views, as in V2.

## 3. Two packets

| | V2 | V3 baseline | V3 test mode |
| --- | --- | --- | --- |
| Both barcodes readable, 12 | 0 opened one | 0 | 0 |
| **One barcode hard to read, 12** | **8 opened one** | **8** | **8** |

**The gap is not solved.** If the second barcode cannot be read, the scanner cannot know there is a second packet. The result is still only a proposal that a person confirms.

## 4. Invented numbers

A damaged or blurred barcode can be read as another number with a valid check digit. 3,483 generated, deliberately damaged barcodes were read once per way:

| | V2 way | V3 test mode |
| --- | --- | --- |
| Invented numbers that passed all views | 12 | **3** |
| Right numbers | 1,504 | 1,422 |

These are single pictures. Real scans need two or three frames, so fewer pass. The same test on 23,309 pieces cut from your photos gave none. Blank scenes, packet text, stripes, cut-off barcodes, QR codes and wrong check digits gave 0 accepted numbers in every version and run.

## 5. Ideas that did not help

| Idea | Result |
| --- | --- |
| Only the red part of the picture, like a laser scanner | 1 more photo of 43, not worth a second pass |
| Sharpening | fewer photos read |
| Enlarging 2× | nothing new, 3× slower |
| Noise removal, another black/white threshold | nothing |
| Half-size picture first | faster, but finds fewer second barcodes |
| Only the middle of the picture | 5 ms saved, finds both codes in 8 instead of 10 of 35 two-packet photos. Rejected |

Light, zoom, focus and the larger picture size cannot be judged without a phone. They are there to be tried.

## 6. Checks

On the final build:

| Check | Result |
| --- | --- |
| `npm.cmd run baseline`: pinned sources, clean build, unit tests | 128 pass, 0 fail, 0 skipped |
| `npm.cmd run check:frames`: V3 baseline | 20 pass |
| same with `--mode difficult` | first run 19 pass, 1 fail; run again alone 20 pass, see below |
| same with `--old-browser` (no frame timestamps) | 20 pass |
| same on the kept V2 | 3 fail, as they must: this is the fault. The run ended there, at the lab checks V2 does not have |
| `npm.cmd run check:browser`: product lookup, links, shops, offline | 42 pass, and 42 in V3 test mode |
| Earlier V1 checks: codes, stop, offline reload, photos | 37 pass, and 6 of them repeated in V3 test mode |

The browser checks cover a known shop link, a public suggestion, an unknown code, a shop label, a conflict, correcting a wrong link, switching shops, double tap, camera refused, stop and restart, going to the background, and late results. The camera in all of them is simulated.

**Failures on the way, and what was done**

- *Background:* a new check failed in all three V3 runs because it expected my new message. The lab already stops the camera in the background, as V2 did. The new code was therefore useless and was removed, and the check now expects the camera to stop. That nothing is recorded was true before and after.
- *Single frame at 30 fps, V3 test mode:* one run failed because none of its 8 attempts happened to contain the single frame, so it proved nothing. No code was accepted. Three browsers were running at once. Alone, 2 of 8 contained it and none was accepted. On a busy computer this check can fail again.
- *Status text and results file:* changed wording broke two frame checks, and item names had reached V2's results file. Both were corrected in the lab, not in the checks.
- *One V1 check* compared the exact list of fields in the results file. It now compares the first 12, because V3 adds fields after them.

## Not verified

- Any phone: iQOO, realme, a slower phone. Real light, focus and hand movement.
- 30 products × 2 phones × 6 attempts, for each way of reading.
- A camera that delivers one picture twice as two captures. Chrome's test camera does this when its video restarts. No software can see that from the timestamp.
- Memory use was not measured.
