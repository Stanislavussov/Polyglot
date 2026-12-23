# Task 95 — Promo codes and features opened for one person

**Status:** built on 2026-12-23 on `claude/promo-links`, not merged · **Date:** 2026-12-23

## Goal

The owner sends a link; whoever opens it and signs in gets the features it names for a while (60 days by default),
without a change of plan. The owner can also open a feature for one user by hand. Close to the end the person is told
once, very gently.

## How it works

- **Admin panel → Promo codes:** create a code, copy the website link (`/promo/CODE`) or the bot link
  (`?start=promo_CODE`), switch it off, see activations, who still studied two weeks after the end, and who bought a plan.
- **Admin panel → Users → Access:** open features for one person, or close them now. Both need a superadmin.
- **Person:** the link or `/promo/` on the website, the link or `/promo CODE` in the bot. The code survives the sign-in and
  the first steps. One account uses a code once.
- **End:** the daily sweep in `apps/bot/src/subscriptions/grant-ending.wiring.ts` (10:22 UTC). Access itself closes by date.

Rules: `packages/core/src/modules/promo/`. Why it is built this way:
[decision](../decisions/2026-12-23-promo-codes-and-personal-access.md).

## Before it works in production

The website link appears in the panel only when `WEB_APP_ORIGIN` is set for the admin API (`deploy/docker-compose.yml`
passes it on). The bot link always works.

## Not built

Lookup by email, discount coupons, packs of extra limits.
