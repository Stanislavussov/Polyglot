# No gift for months of study

**Date:** 2026-12-25 · **Status:** accepted

## Context

Five counted months of study gave a paying learner 30 days of their plan. The Progress page that showed it is to be
replaced by the Path (Task 100), so the gift had to move or go.

## Decision

The gift is removed at once, with everything that only served it: the month ledger, the daily close, the deploy
backfill, the month bars and its settings. The owner's reason: nobody is looking for it yet, and it is simpler.

- A `reward` subscription already granted still runs to its end; `REWARD_PROVIDER` stays for those rows.
- The table `progress_months` stays for one release, because the old image writes it during a deploy. Drop it next.
- Promo codes and plans given by an admin (`gift`), and the rewards for shared dictionaries, are not affected.

## Rejected

- **Moving it to the Path:** keeps a rule nobody asked for.
- **Letting started cycles finish:** the old code would live up to five more months.

## Breaks if

Someone in production was counting on their months: nothing tells them the gift is gone. This was not checked.
