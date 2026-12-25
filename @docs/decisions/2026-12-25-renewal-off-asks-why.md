# Turning the renewal off asks to confirm, and why

**Decision:** "Turn off renewal" is a quiet button at the very end of the plan page, not in the plan's card; turning it back on stays in the card. It opens a sheet that says what happens, asks to confirm and asks what was not liked (six reasons and a free text). The answer is optional and is saved as ordinary feedback (`reported_issues`, area `plan`), so it is in the admin panel and in the support mail.

**Why:** The owner asked for it on 2026-12-25: a customer who leaves should at least say why. It replaces the "no confirmation dialog" of `2026-12-23-customer-switches-renewal-off.md`.

**Rejected:**
- A required answer: leaving must stay as easy as subscribing.
- A table of its own for the reasons: feedback already has storage, a screen and a mail.

**Breaks if:** the feedback request fails after the switch: the renewal is off, and the answer is lost without a word to the customer.
