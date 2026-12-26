# Task 97 — One place for what a person may use, and how much

Status: **design, waiting for the owner's answers** (see the end) · 2026-12-24

**Already built (2026-12-25):** the admin panel's **All Features** page (`/feature-list`): every feature by category, with
its modes, the plan it starts with and today's numbers. Names and order are in `apps/admin-api/src/feature-catalog/catalog.ts`;
who has what is computed from the plans. A test fails when a new feature is missing from it. **Change** on a row moves the
feature to another plan or role and sets its number per plan (`@docs/decisions/2026-12-25-features-move-in-the-admin-panel.md`).

**Also built (2026-12-26):** **Who Spends What** (`/request-stats`): every person with what their AI calls cost and on what;
opened, "12 of 30 today" for each of their limits. It is the usage half of "A person" below, and the real spending to
size a budget per person by.

## Goal (owner)

- Every feature has its own limit, because some cost many tokens and some almost none.
- A feature can be in different plans with different numbers, and can be opened for one person, also with a number.
- A feature the person has not paid for shows a placeholder that says how to get it.
- Roles stay User, Tester, Admin. A user is on a plan.
- Simple to manage in the admin panel, simple to maintain, and it never breaks what a person is in the middle of.

## What is wrong today

| Where a limit lives | What it holds | In the admin panel |
|---|---|---|
| Columns of `rate_limit_plans` | translations, video, mentor, grammar check | yes |
| `plan_feature_access` | etymology, clarification, audio, voice, mentor: yes or no, no number | yes |
| JSON in `system_settings` | quick translations, photos, talk minutes, lessons | no, only in the database |
| Fallback table in `settings.service.ts` | a copy of the plans; says 10 free translations, the seed says 30 | no |

- Etymology, clarification, audio and voice input have no number: and word audio, voice input and etymology are not
  even written to the ledger the safety ceiling counts, so nothing stops a loop there.
- `translation_limit` is read as a **monthly** number for translations and as a **daily** number of credits for the
  other AI calls (`checkAiQuota`), so changing one changes the other.
- Every limit has its own function and its own refusal, and the bot and the website word them separately.
- Placeholders name plans in fixed text ("available in Pro"). Move the feature to Plus and the text is wrong. Some have
  no link to the plans; the extension's has none.
- A personal grant has no number of its own.

## The model

**One line answers everything:** *this source gives this feature, this many times, per this period.* A source is a
plan or a personal grant.

| Line | Meaning |
|---|---|
| no line | not included → placeholder |
| a number and `day` / `month` / `lifetime` | included up to that number |
| an empty number | no plan limit; the safety ceiling still holds |

**The rule, once, in `packages/core`:**

1. Switched off for everyone → `off`, the button is not shown.
2. Tester or Admin → open, up to the safety ceiling.
3. Otherwise the person's plan and open grants are looked at. Any of them with something left opens the feature.
   Numbers are not added together: a grant of 20 on a plan of 30 stays 30.
4. No line anywhere → `locked`. Lines, but nothing left → `spent`.

```ts
type FeatureAnswer =
  | { state: "ok"; left: number | null; resetsAt: Date | null }
  | { state: "spent"; limit: number; resetsAt: Date | null; offer: PlanOffer | null }
  | { state: "locked"; offer: PlanOffer | null }
  | { state: "off" };
```

`offer` is the cheapest plan on sale that has the feature (for `spent`: that gives more), read from the same lines, so
the placeholder is right by itself after any change in the panel. The bot, the website and the extension only draw it.
A feature nobody sells has no offer and is not shown at all.

### Database

- `plan_feature_access` gets `limit_count` (null = no plan limit) and `limit_window`. Existing rows read as
  "no plan limit", which is what they mean today.
- `promo_codes` and `feature_grants` have `limits`: a number and a period per feature (**done** for the extension, the
  only feature that reads it so far). A feature without one takes the
  smallest number among the plans on sale, as the mentor does already. It is never unlimited by omission.
- `translation_requests` gets `feature`, instead of recognising a call by the text `[mentor]`. Video, talk and lessons
  keep counting from their own tables.
- Later, once nothing reads them: the old limit columns, the limits inside JSON and the fallback copy go
  (expand/contract, `deployment.md`).

### Code

One registry, one entry per feature: key, what one use is, how uses are counted, safety ceiling. A new feature is one
entry, one name in the locales and one row to fill in the panel. A test fails if any of them is missing.

### Admin panel

- **Plans:** one table, features down, plans across. A cell is `—`, `30 / day` or `∞`, edited in place.
- **A person:** role, plan, and the same features with "used 12 of 30 today" and where it comes from. "Give" asks for a
  number and an end date.
- **Promo code:** the same choice, so a set for teachers is made once and given by link.

## It must not break what a person is doing

- The check is before the start. A talk, a video or a card that has begun is finished.
- A failed answer is not counted.
- A locked button stays where it is and explains itself on tap; the page does not change shape between plans.
- When access ends, everything already made stays: words, cards, the arranged template, mistakes.
- A smaller number set in the panel applies to the next use.

## Starting numbers

**Bold** is new and proposed; the rest is what works today. The new ones are guesses until the real usage is looked up
in `product_events`.

| Feature | Free | Plus | Pro |
|---|---|---|---|
| Translations | 30 / month | ∞ | ∞ |
| Clarify, other meaning | — | **50 / day** | **200 / day** |
| Etymology | — | **30 / day** | **100 / day** |
| Word audio | — | — | **200 / day** |
| Voice input | — | — | **100 / day** |
| Mentor | — | 30 / day | ∞ |
| Grammar check | 5 / day | 50 / day | ∞ |
| Video | — | 20 / month | ∞ |
| Quick translations (extension, photo words) | 30 / day | 150 / day | 300 / day |
| Photos (words) | 5 / day | 30 / day | 60 / day |
| Photos (translation; the numbers are never shown) | — | 25 / day | 30 / day |
| Recorded lessons (testers only for now) | — | — | 8 / month |
| Live talk (admins only for now) | 3 min / month | 60 min / month | 300 min / month |

Articles, word picking and expressions share one daily pool of credits today (Free: 30 a day, a side effect of the
translation number). Each gets its own row, first with what that pool allows now.

**The teacher:** Free, plus a personal grant: extension **150 / day** for translations, etymology and audio together,
and **100** translations a month so that saving words does not stop at 30. This replaces the grant without a number
that is on this branch now.

**A day is the learner's calendar day** (owner, 2026-12-25): every daily number comes back whole at their midnight
(`learnerDay`). It used to be a sliding 24 hours, and the screen always promised "in 24 hours". Two days' worth around
midnight is accepted.

## Order of work

Each step can go live alone.

1. The rule, the registry and the new columns, filled with today's numbers. Nobody notices a change; tests compare the
   old and the new answer for every plan and role.
2. The admin table and the person's page; grants with numbers.
3. One placeholder in the bot, on the website and in the extension.
4. The new numbers from the table above.
5. Remove the old columns and copies.

## Rejected

- **A role or a plan per kind of person** ("teacher"): it ends up as a list of exceptions, and buying Plus would
  replace it. A grant lives next to any plan.
- **One pool of credits for everything:** one number, but a person cannot tell what a tap costs, and heavy reading
  would use up the mentor.
- **Adding a plan and a grant together:** nobody could say from the panel what a person really has.

## New direction from the owner, to be thought through (2026-12-25)

Not now, but before step 1 is built: limits should follow a **budget per person**, not a number per feature. Hidden weekly
and monthly limits, as AI products have them, over everything the person uses; the plan sets the size of the budget. This
reverses "One pool of credits for everything" under Rejected, so that reason needs an answer: how a person learns why they
are stopped, and how heavy reading is kept from using up the mentor.

Then a soft way over for the people who use the site today, who are test users: lower what Free gives so that it is not
abused, sort every existing person into the right plan or grant, and lead them to a subscription. It needs a plan of its
own: who is where now, what each loses, what they are told and when.

## For the owner to decide

1. May paying people get daily limits on etymology, clarification, audio and voice, which have none today?
2. Are the teacher's numbers right?
