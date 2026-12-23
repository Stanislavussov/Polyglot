# Promo codes and personal access

**Decision:** what a person can use is their plan plus what was opened for them personally, by a promo code or by an
admin. Both live in one table, `feature_grants`, and `createFeatureAccess` is the only place that adds them up, so the
bot, the website and the extension follow at once. Personal access only opens; it never closes what a plan gives.

**Why:** plans and prices stay as they are, and a person can still be given one feature. The access has a date and ends
by itself. A code belongs to an account, not to a browser.

**The ending is quiet:** one message 3–4 days ahead, with the person's own numbers, and only if they used the feature.
What stays theirs comes first, the plan last. Without Telegram messages the same words wait on the website until closed.
Someone who saved 30 words in the last month gets 14 more days, once. A gift shorter than 14 days ends in silence.

**Rejected:** discount coupons, lookup by email (Telegram-only accounts have none), closing features for one person,
reminders and countdowns.

**Not confirmed by the owner:** 30 words for 14 more days; the mentor opened on Free gets the smallest daily allowance
on sale; a code is left unspent when a paid plan already has everything in it.

**Breaks if:** a feature that is not in `GRANTABLE_FEATURES` has to be given away: it needs its own look at limits first.
