# V1 | Optional barcode training photos

The lab does not train or upload anything. Use ordinary mode for benchmark timing.
Collect photos in a separate pass. The checkbox starts off; opening the camera
alone does not add an image to the batch.

1. Open the rebuilt lab in Chrome, reload online once, then check for the
   Training photos only checkbox and Local cache ready. Close stale tabs if needed.
2. Use only permitted packaging in front of a plain background. Keep people,
   bills, payment details and addresses out of the full camera view.
3. Enter the printed digits independently, including leading zeros. Select the
   correct condition. Never copy a guess from the scanner into the answer key.
4. Turn on Training photos only and start the attempt. On a read the preview
   is the accepted frame; on a miss it is the last processed frame, not a
   photo taken afterwards. No frame is captured from an incomplete attempt.
5. Review the preview and printed digits. Keep useful misses as well as hits.
   If the barcode is not visible, don't label that photo as a visible barcode.
   Discard private or mislabelled photos. The normal scan result stays intact.
6. Download training ZIP. Verify the files, then clear the batch. Stop releases
   the camera, not the reviewed batch. Leaving/reloading the page, clearing or
   switching off discards in-tab photos. Already downloaded copies remain.
   The browser may sync its Downloads folder independently: use private local
   storage outside Git and outside synced folders.

## What is in a batch

Up to 10 full-resolution lossless PNGs or 20 MiB of PNGs, whichever comes first.
One per kept attempt, no video, no continuous photo storage, no uploads or
training in the browser. Each ZIP is a snapshot: clear after checking it. When
combining downloads, deduplicate by session + attempt. Never commit the ZIP,
extracted manifest or frames. The ordinary Download results JSON stays photo-free.

manifest.json links samples to frames/0001.png etc. Attempt numbers can have
gaps. Each sample retains scene, dimensions, timing, per-state counts, frame index
(1-based), final frame state, accepted digits and separately entered expected
digits. Digits are strings. The reader never uses the expected answer.

- Manually entered digits are proposed labels, not verified ground truth. A
  wrong read is a model output, not a training target. A failed read is not a
  negative sample if a barcode is visible.
- Two packets means do not select a single item, not that no barcodes exist.
  Annotate all visible codes for a detector. Verify No barcode controls too.
- Missing expected digits are unlabelled. A printed number alone does not give
  a bounding box. Review visibility, annotate regions when needed, and reserve
  different products and capture sessions for final testing.
- This is a barcode dataset only. MRP and dates need their own reviewed labels.
  No changes to recognition thresholds, checkout or stock. Stop at V1.

## Phone check

With photos off, scan a packet and check the ordinary JSON only. Enable photos,
keep one success and one difficult miss, discard a third, then download offline.
Confirm that the ZIP has just those two images plus the manifest with the right
expected digits and scene. Clear, reload, and verify the checkbox is off.
