# Plans are priced in euros

**Decision:** Plan prices are in EUR everywhere they are shown or charged (`PLAN_CURRENCY`). The catalog numbers stay, so $5 and $10 become €5 and €10. The user chose this on 2026-12-23.

**Why:** The Comgate shop refuses USD, so a purchase could not start. The buyer's bank converts euros from any card currency.

**Based on:** Verified on 2026-12-23 against the Comgate test shop. USD returns code 1306 "No valid method specified", with and without `initRecurring`. EUR with `initRecurring` is accepted (code 0). The bot, the site and the admin panel read one catalog price, so they show one currency.

**Rejected:**
- CZK: accepted by the shop, but unfamiliar to buyers outside Czechia.
- USD: Comgate would have to enable it, and it is not known whether they can.
- Renaming the `price_usd_cents` column: needs an expand/contract migration and changes nothing for users.

**Breaks if:** the production shop has other currencies than the test shop (not checked), or Telegram Stars sales need a price of their own.
