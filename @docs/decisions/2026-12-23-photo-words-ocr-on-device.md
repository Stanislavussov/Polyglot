# Words from a photo: the AI picks and translates, OCR on the device finds the place

**Decision:** the website sends the shrunk photo to our API, where one `gemini-3.1-flash-lite` call names up
to 10 useful words with translations. Tesseract.js, served from our own origin and run in the browser, finds
where they are printed. The photo is not stored. Daily limit: Free 5, Plus 30, Pro 60 photos
(`system_settings`, row `photo_words`). Another tapped word uses the quick translation's limit; a saved word
counts as one normal translation.

**Why:** the owner wants the translations on the photo itself and words saved with a tap, in the browser and
the installed web app. No OCR of our own, no new vendor or key, no OCR bill.

**Based on:** measured on 2026-12-23 on four rendered pages (Czech and German, tilted, noisy, small print).
The cheap model alone placed 18 of 32 words correctly; Tesseract located 363 of 374. About $0.0008 a photo.
Real phone photos and iPhones were not tested. The limits are the developer's proposal, not the owner's.

**Rejected:** places from the AI model (inaccurate, or 7-43 s and up to $0.03 on `gemini-3.7-flash`); Google
Cloud Vision (a new vendor and a bill; the fallback if real photos prove too hard); OCR on our server (load).

**Breaks if:** real photos are curved, dark or handwritten more often than flat. The list of words under the
photo still works then; only the marks are missing.
