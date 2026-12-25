# Task 100 — A history of photos, and object storage for it

Status: **put off by the owner, not to be built now** · 2026-12-25. The questions at the end are still open.

## Goal (owner)

Keep the photos a learner had translated, so they can be opened again on the website, for about 30 days, then clean them
up by themselves. Think whether it is time for object storage such as Cloudflare R2.

## Today

A photo is read by the model and dropped (`2026-12-25-photo-translated-in-place.md`). There is no object storage in the project.

## Proposal

**R2, yes, but with this feature and not before it.** Photos belong neither in Postgres (Neon bills storage, and every
backup and branch carries them) nor on the disk of the VPS (it fills up, and has no copy).

- **Bucket:** private. The browser never gets its address: it asks our API, which checks whose photo it is.
- **Port:** `ObjectStoragePort` (`put`, `get`, `delete`) in core, one S3-compatible adapter, so R2 can be swapped.
- **Row:** `photo_scans`: user, object key, tab, language, the blocks with their translations, date. Opening an old photo shows
  the stored answer: no AI call, no daily limit spent.
- **Cleaning without a cron:** a lifecycle rule of the bucket deletes objects after 30 days. The API never shows a row older than
  30 days, and the telemetry retention that already runs deletes the rows. Nothing wakes the database on its own timer.
- **Where it is seen:** "Recent photos" in the camera sheet, a row of small pictures; a tap opens one as it was.

## Cost

R2, list price on 2026-12-25: 10 GB free, then $0.015 per GB a month, no charge for traffic out. At about 0.4 MB a photo
(an estimate) the free part holds some 25,000 photos at a time. 100 people with 5 photos a day keep 15,000.

## Privacy, before the first photo is stored

People photograph passports, letters and prescriptions. So:

- the sheet says that photos are kept for 30 days, and offers "do not keep";
- one photo or all of them can be deleted at once, and deleting an account deletes them too;
- the privacy policy names the storage and the term; the bucket is in the EU;
- nobody opens learners' photos in the admin panel.

## For the owner to decide

1. Are photos kept by default, or only when the learner turns it on? Proposed: on by default, with the notice and the switch.
2. Who has the history? Proposed: Plus and Pro, as the translation of a photo.
3. The owner creates the R2 bucket and its key.
