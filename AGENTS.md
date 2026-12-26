# Polyglot — AI Assistant Instructions

Harness entrypoint. The hard rules below bind every change; the stable detail lives in
`@docs/agents/` — read the file a rule points at before working in its area.
`CLAUDE.md` is a symlink to `AGENTS.md`: edit `AGENTS.md`.

## Hard Rules (never violate)

### 1. Quality Gate After Every Change

After any source change, run:

```bash
pnpm build && pnpm lint && pnpm lint:deps && pnpm lint:knip && pnpm test && pnpm db:push
```

Fix every failure before moving on — a deferred fix is an unfinished change. `pnpm db:push`
stays last. Markdown-only changes skip the gate; verify the rendering instead.

### 2. No `any` Types

Never `any`, `// @ts-ignore`, or `// @ts-expect-error`. Fix the underlying type.

### 3. Database via Drizzle Kit

Edit `packages/adapters/db/src/schema.ts`, then `pnpm db:generate` to capture the migration
and `pnpm db:push` to apply the schema to the local/dev database. `pnpm db:check` validates
the migration journal — it detects no drift.

- **Never run `pnpm db:migrate` on `develop`, even with user approval**, and never run it
  locally as an agent on any branch. Migrations are applied by CI/deploy only: merging to
  `master` migrates production, pushing `develop` migrates the dev DB.
- Generated migrations are read-only: no hand edits, no raw SQL. Destructive schema changes
  follow expand/contract (`@docs/agents/deployment.md`).
- **A background job never polls the database on its own timer.** Neon bills while awake and
  suspends after five idle minutes, so a short timer runs it around the clock (2026-10-30
  outage, 2026-12-09 bill). Send the bot a `BotSignal` when there is work, or run in the
  scheduler's `whileDatabaseAwake`.
- `db:push` syncs schema only. Seed rows reach a dev DB through the CI-applied migration or
  an idempotent Drizzle upsert.
- Hand-writing a data-seed migration: take the column list from the **current** schema file,
  never by copying an `INSERT` from an older one — that re-introduces a dropped column and
  fails with `42703`, which then re-fails on every later deploy.

### 4. No Logic in Index Files

Index files hold re-exports only. Import from the source module instead of growing a barrel.
Framework-required entry points are the exception.

### 5. Spec-First Testing

Write the behavior spec first, derive tests from it, then implement in red-green-refactor
slices (`@docs/agents/testing-strategy-tdd.md`). When a change needs no new test, name the
existing test or static check that already covers the behavior.

**E2E coverage is mandatory for cross-cutting flows.** A flow that crosses layers (bot
command/callback/conversation → service → persisted state, or scheduler → delivery) is not
done without an `*.integration.test.ts` driving it through the real dispatcher against real
Postgres — read the `bot-testing` skill (`.claude/skills/bot-testing/SKILL.md`) first, then
run `pnpm test:integration`, since the standard gate runs the unit lane only. Skip only by
naming the integration test that already covers the flow.

### 6. Deployment & Host Provisioning

Two separate pipelines, never conflated: app deploy (`.github/workflows/deploy.yml`, on push,
containers only) and host provisioning (`deploy/ansible/site.yml` via `pnpm ansible` — UFW,
Docker, nginx, certbot TLS). Details: `@docs/agents/deployment.md`.

- Run `pnpm ansible` against production only on an explicit, separate user request for that
  exact action — same posture as `db:migrate`. Confirm DNS points at the VPS first; certbot
  burns Let's Encrypt quota on failure.
- Changed `deploy/ansible/**` or nginx routing? The change is dormant until re-applied. Added
  an infra var to `.env.prod` that Ansible or the deploy workflow consumes? Push it with
  `gh secret set` or CI runs stale. Surface either even when you cannot execute it.
- **A change that repairs or backfills rows is not done when a script works locally.** It
  rides `deploy.yml` as an *unconditional*, idempotent step with its removal written down
  (`@docs/agents/deployment.md` → Data changes ride the deploy).

### 7. Comments Carry the Why, Not the What

Comment where the code cannot state its own reason: a workaround for an external quirk
(Telegram/API/driver), a non-obvious invariant or ordering constraint, a deliberate trade-off,
a gotcha that already caused an incident. Name the cause so the comment stays checkable.

Names, types, and tests carry the rest. A handler whose signature states its contract needs no
JSDoc; a block that seems to want a *what* comment wants extraction into a named function.
Delete restatements and section banners on sight when editing nearby code. One `//` line beats
a block.

### 8. UI Requests Mean the Web App

A request about the UI ("menu", "page", "sidebar", "site") targets `apps/web` — the learner's
web app. Touch `apps/admin` only when the request names the admin panel; its design is not a
priority.

Every new or changed screen in `apps/web` meets seven checks before it is done
(`@docs/agents/web-design.md` → Principles, Every screen and platform, Scenarios to try on every UI change,
Accessibility, Long and short text, Reuse before you build):

- **One explicit action, no noise:** one filled button on a screen, named by what it does; no second way beside it, and
  no line, icon, caption or counter that would not be missed. The audit counts the buttons; the rest is judged by eye.
- **Every screen and platform:** phones and tablets, upright and on their side, split view and
  desktop; Safari's engine as well as Chrome's. Run the visual audit with `VIEWS=all` in both
  engines, look at the shots, and name in the reply what was not checked on a real device.
- **Used, not just looked at:** the scenarios that apply are tried — turning the phone, the open
  keyboard, a popover at the edge of the screen — and one found broken gets a check in the audit.
- **Accessible:** keyboard-reachable, a visible focus, a name for every control, state not shown
  by colour alone, AA contrast, focus moved to new content that replaces the old.
- **Any text length on a phone:** checked at 390px with the shortest and the longest locale and a
  long user value — nothing overflows, overlaps or is cut off without a way to read it.
- **Never waiting for a plain save:** what only has to be stored is shown as done at once (optimistic), and taken back
  with a message if it fails (`@docs/agents/web-design.md` → Do not make the learner wait for a save).
- **Reused, not re-built:** an existing shared component or class is used or extended; a new
  pattern used twice becomes a shared component.

### 9. Ports and Adapters, Shared by Every Channel

Every external system (payment provider, AI, DB, Telegram, push) sits behind a port in
`packages/core/src/ports/` and an adapter in `packages/adapters/*`. A rule that decides
money, access or state lives once in `packages/core` and is reused by the bot and the web —
never copied into an app. A new channel or provider is a new adapter plus wiring in the
app's composition root, never a second implementation of the rule. Build the smallest port
the current use needs; add a method when a second caller needs it, not before.
Details: `@docs/agents/architecture.md` → Ports and adapters, Payments.

### 10. Every Change Serves Every Learner

Before a change is done, walk it through each kind of person it reaches and fix what reads
wrong or breaks for any of them — text, layout, limits and errors alike. A screen written for
one group silently excludes the rest (the login page once spoke only to bot users).

- **Lifecycle:** brand-new (not onboarded, empty dictionary), returning, long-absent.
- **Plan:** free, trial, paid, subscription expiring or expired, limit reached today.
- **Channel:** bot only, web only (signed up with Google), both linked; Telegram blocked or slow.
- **Age and taste:** teenagers and grown men as much as anyone. Kindergarten is not welcome: pictures, names and
  rewards are restrained and well made (a cut-stone wolf in a steel frame), never cute food, cartoon mascots with props,
  meadows or baby talk (owner, 2026-12-24). Check: would a grown man show it to a friend without embarrassment? Only the
  learner's own monster and the section made for children are exempt.
- **Context:** every interface language we ship, phone and desktop, light and dark, slow network.
- **Access:** admin and tester (sees unreleased things), deactivated account.

Name in the commit or the reply which groups the change affects and how each was checked;
a group left unchecked is said out loud, never assumed fine.

## Guidance Map

`@docs/` is the canonical documentation directory — never a top-level `docs/`.
Read the relevant `@docs/agents/` file before editing its area:

- `architecture.md` — layers, dependency direction, per-module contracts.
- `testing-strategy-tdd.md` — spec-first workflow, test lanes, what to test.
- `observability.md` — traces, event vocabulary, product events.
- `deployment.md` — app deploy, migrations, data changes, provisioning, secrets.
- `web-design.md` — website look: minimal and large, the only allowed type scale, shared components.
