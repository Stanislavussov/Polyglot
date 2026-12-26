# Task 99 — An admin panel that answers, and metrics as a domain of their own

Status: **plan, waiting for the owner's answers** (see Open questions) · 2026-12-25. Step 4 is done (2026-12-26), see below.

## Goal (owner)

- Know how people behave. The data must be short: a summary, not walls of tables.
- The panel has too much in it. Restructure all of it, in several tasks, not one.
- Metrics and logging become separate domains. Metrics are collected, sent with a prompt through the OpenRouter adapter
  to a light model, and come back as a structured answer.
- The answer is shown in the panel on request: pick a period (a week, the latest days, a range), press, read.
- Track only the most important things in each area: acquisition, retention, critical problems, work with keys.

Everything below is the developer's proposal, not yet approved.

## What is there today

- **18 menu items in one flat list.** Numbers are spread over five pages (Dashboard, Request Stats, Features, Product
  Metrics, Games and Modes), next to settings, content and support.
- **The dashboard does not answer the owner's questions.** Four counters, the OpenRouter key and three technical charts.
- **"Active Today" is wrong.** It reads `last_interaction_at`, which only the bot writes (`apps/bot/src/middlewares/auth.ts`):
  a person who uses only the website is not counted. The same total includes the team and test accounts.
- **Good data already exists:** `product_events` (30 days; `feature.run` 90; `practice.*` kept), `ai_request_latencies`
  (cost, errors, feature, channel, plan; 90 days), `subscriptions`, `payments`, `notification_deliveries`,
  `reported_issues`. Logs are in Loki for 14 days.
- **Missing:**
  - where a person came from: nothing is stored;
  - installed app or browser tab: the site knows it, the server never hears it;
  - retention: no daily record of who was active, and most events are gone after 30 days, so older months cannot be compared;
  - errors as numbers: they are only in Loki, Prometheus and the Grafana alerts.

## Domains

| Domain | Question it answers | Where |
|---|---|---|
| **Logging** (exists) | What did the process do? For finding a fault | `packages/core/src/observability`, Loki |
| **Metrics** (new) | How many, and is it better or worse than before? | `packages/core/src/modules/metrics` |
| **Insights** (new) | What does it mean, in a few lines? | `packages/core/src/modules/insights` |

- Logging does not go inside metrics: a log line is text about one event and expires in 14 days, a metric is a number that is
  compared over months. Metrics may *read* logs as one of their sources, through a port.
- Metrics know nothing about AI. The numbers stay correct and visible when the model is down.
- Insights take a finished snapshot of metrics and turn it into text. They never touch the database tables or the logs.

```
Postgres ──┐
Loki ──────┼─► metrics: snapshot(period) ─► insights: prompt ─► AI port ─► OpenRouter
OpenRouter ┘            │                                          │
   key                  └────────────► admin panel ◄───────────────┘
```

Ports: `MetricsSource` (Postgres adapter), `LogStats` (Loki adapter, counts by event name only), and the AI port that exists.

## The numbers to track

One list in code: key, name, area, how it is counted, whether up is good. Up to four per area; a new one replaces an old one.
Each is shown with the previous period of the same length. The team and test accounts are left out everywhere.

| Area | Numbers |
|---|---|
| **Acquisition** | new people; where they came from; share that finished onboarding; share that saved a first word |
| **Retention** | active people a day and a week; came back on day 1, 7 and 30; app, browser, bot or several |
| **Use** | top features by people; features nobody touched; games finished |
| **Money** | paywall → plan → paid; new, lost and active subscriptions; income; AI cost, also per active person |
| **Health** | failed translations and AI calls; slowest usual answer time; undelivered notifications; new reports |
| **Keys** | OpenRouter: credit left, days until it runs out at this pace, expiry; failures by provider |

## The summary

- **No separate agent that walks the server.** Code collects the numbers, the model only words them: one call, no access to
  the server, the logs or the database. An agent would be slower, cost more, need a login to production, and could count wrong.
- **Input:** the snapshot as JSON, both periods. Only totals: no names, no ids, no message text. Logs contain what people
  wrote, so a log line is never sent, only counts by event name.
- **Output, by schema:** one headline; up to five findings (area, what changed, metric key, good / bad / neutral); up to three
  things worth checking. The panel takes every number from the snapshot by its key, so the model cannot invent one.
- **Small numbers:** below a threshold the finding says "too few people to tell" instead of a percentage.
- **On request only.** Saved with its period, model and cost, so opening it again is free and older ones can be compared.
- The model is chosen in AI Models like the others. Its cost is recorded as our own, not a learner's.
- If the model fails, the page still shows the numbers and says that the summary did not come.
- `admin-api` has no `OPENROUTER_API_KEY` in `deploy/docker-compose.yml` today, although its routes read it, so the
  dashboard's key card most likely says "not configured" in production (to check). It is added there in step 5 or 6.

## The new panel

Six sections instead of 18 items. No function is dropped before the owner agrees.

| Section | Holds | Today's pages |
|---|---|---|
| **Overview** | period, summary, the areas above, what is broken now | Dashboard, parts of Product Metrics and Request Stats |
| **People** | users, access, promo codes, reports | Users, Promo codes, Reports |
| **Product** | details behind the overview: features, games, funnel, lookups, notifications sent | Features, Games and Modes, Product Metrics, Request Stats, Dictionary Lookups, Notifications |
| **Content** | what learners see | Demo Cards, Word Picker, Release notes |
| **Plans and AI** | limits, models, prices, speed, keys | Rate Limits, AI Models, charts from the Dashboard |
| **System** | settings, architecture | Settings, Architecture |

- An area on the overview opens its details in Product; nothing is shown in two places.
- The Rate Limits page is redesigned in [Task 97](./97-feature-limits.md); here it only moves.
- Grafana stays for faults and alerts. The panel links to it and does not copy it.

## Work plan

Each step is a task of its own, ships alone and leaves the panel working.

1. **Start collecting what is missing.** First, because it cannot be restored later.
   - One row per person, day and surface (`app`, `browser`, `bot`, `extension`) with the device kind, kept for good.
     Answers "how many installed", "how many in the browser" and retention.
   - Source of a new person: a link tag (`?from=` on the site, `start=from_` in the bot), stored once at sign-up.
   - Install is counted by opening the installed app: iPhone does not report the install itself.
   - The privacy text is checked against the new data.
2. **Metrics domain:** the list of numbers, periods, comparison, Postgres adapter, tests on real Postgres. Corrects "Active Today".
3. **Overview page** with the numbers, no AI yet. Useful by itself.
4. **Regroup the menu** into the six sections. **Done 2026-12-26**, with a search over the whole panel (⌘K, Ctrl K or `/`).
   - The sections are Overview, People, Features and plans, Statistics, Content, AI and system: what is changed stands apart
     from what is only read. No address changed and no page was dropped.
   - `apps/admin/src/lib/navigation.ts` is the one map: the menu, the headings, the overview and the search are made from it.
     A test fails on a page that is not in it.
   - The technical charts and the key moved from the dashboard to **AI speed and key** (`/ai-health`), and the onboarding
     funnel to **Sales funnel** (`/product-metrics`).
   - "Active Today" is called "In the bot, last 24 hours" until step 2 counts the website too.
   - The panel is made for a phone first (the owner, 2026-12-26). Below 1024 px the main pages, the search and the menu are
     in a bar at the bottom, windows open from the bottom, and a table is a list of cards: `phone-cards` in
     `apps/admin/src/styles/tailwind.css`. A test fails on a table without it, or on a cell that does not say what it is.
   - Taken out on 2026-12-26, because nothing in the product read them: the page **Translation presets**, the **Review
     schedule** settings, three of the notification settings (default kind, days until inactive, most times a day) and
     "Videos a month".
   - **Left for the next release:** the table `translation_presets` leaves `schema.ts` once this release is on
     production, not before (expand/contract, `@docs/agents/deployment.md`).
5. **Insights:** prompt, schema, saved summaries, the button.
6. **Health and keys:** the Loki adapter, credit forecast, provider failures.
7. **Clean up:** merge the duplicate statistics pages, remove what the owner agreed to remove.

Steps 2–3 can go in parallel with 4. Step 5 needs 2. Step 6 needs 2.

## Open questions (owner)

1. **Keys.** Is "work with keys" the API keys (OpenRouter: credit, expiry, failures), as planned here? Or promo codes, or
   search keywords that bring people?
2. **Acquisition.** Which channels bring people now or soon (Telegram channels, ads, friends, search)? The link tags depend on it.
3. **Active.** What makes a person active on a day: opening the app, or doing something (translated, saved, played)?
   Proposal: doing something; openings are counted separately.
4. **Installed.** Is a person who has not opened the app for 30 days still "installed"? Proposal: show "ever" and "last 30 days".
5. **Summary by itself?** Only on request, as asked, or also once a week to Telegram?
6. **Language** of the summary and of the panel: Russian, or English as the panel is now? **Answered
   2026-12-26 for the panel:** it stays English. Open for the summary.
7. **Price.** What may one summary cost, and is a limit per day needed?
8. **Which pages are never opened?** They are the first candidates for removal: Dictionary Lookups, Architecture,
   Word Picker?
9. **Rewrite or regroup.** Proposal: keep Astro and Vue and replace page by page. A rewrite from zero stops everything else
   and gives the same pages later.
10. **Phone.** Will the panel be read on a phone? **Answered 2026-12-26:** yes, every page is designed for a phone first.
11. **Children.** Kids mode is counted with no account. Proposal: it stays out of everything about a person.
