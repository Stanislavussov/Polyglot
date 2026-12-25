# A photo is translated in place, for Pro; words from a photo stay for everyone

**Decision:** the camera on the website shows the same photo with its text replaced by the translation. One
`gemini-3.1-flash-lite` call reads, translates and says where each text is; the browser paints the translations
over the photo. The AI finds the language, the learner confirms or changes it, and it may be any language, not
only those we teach. Only Pro has it (`photoTranslate`). The words from a photo
(`2026-12-23-photo-words-ocr-on-device.md`) remain as the second tab, on every plan as before. The photo is not
stored. Up to 50 photos a day (`system_settings`, row `photo_translate`).

**Why:** the owner asked for it on 2026-12-25: roughly what Google does, to help a learner who travels, where the
quality of the translation matters less than any language working. The phone comes first; the desktop has it too.

**Based on:** measured on 2026-12-25 on 11 rendered pages (Turkish, Japanese, Thai, Greek, Arabic and others).
$0.0005-0.0024 and 1-4 s a photo. Signs and menus came out readable. On a dense two-column page the places drift
by up to a line, and a line of the original may show between the translations. Two real photos from Istanbul: a city
sign came out clean; a menu standing at an angle reads well, but its slanted original shows beside the level text. The
50 a day is the developer's number, not the owner's: about $3.6 a month if somebody used all of it.

**Rejected:** finding the lines with Tesseract as for the words (it needs the language first and a download per
script); an image model that redraws the photo (dearer, slower, may invent what was not there); trusting the
model's own "I am sure of the language" (it was always sure, also of a sign that fits four languages).

**Breaks if:** real photos are mostly dense text. The list under the photo still has everything then.
