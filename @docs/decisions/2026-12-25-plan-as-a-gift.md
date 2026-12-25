# A plan can be given for some days

**Date:** 2026-12-25 · **Status:** accepted

## Context

A promo code opened single features only. The owner wants to give Plus or Pro for a month or two, by a link or to one
person, and to manage it later.

## Decision

A gift is a `subscriptions` row with the provider `gift`, beside the `trial` and `reward` rows that already work without
a payment, plus a `feature_grants` row that says where it came from. The start date is decided once, in `planGiftStart`
(`packages/core/src/modules/promo/promo.ts`); the nightly renewal sweep ends it.

- A gift never touches a paid subscription. The code stays unspent, so it can be used after the paid plan ends.
- A gift always has an end. Without one it would be a plan set by hand, which the Users page already does.
- The month of Free translations starts after the gift, as after the first week.

## Rejected

- **Opening all the plan's features one by one:** translations, videos and the other numbers would stay as on Free.
- **Adding gift days to a paid subscription:** moves the date of the next charge, which the payment provider also keeps.
