# Deployment Rules

Two pipelines, never conflated.

## App deploy — `.github/workflows/deploy.yml`

- Push to `master` → production VPS; push to `develop` → dev VPS. Containers only — never
  nginx, TLS or host packages. Order: CI and images side by side → migrate → seed → data
  steps → `up -d` → health gate. `deploy` needs both green; images of a red commit are pushed
  but never deployed.
- Branch selects the GitHub environment. `production` has no secrets of its own (inherits
  repository secrets); `development` overrides only what differs, under the same names.
- Image names, ports, `NODE_ENV` and `*_URL` are computed in the workflow. Never store them
  as secrets.
- Dev DB: each dev deploy cuts Neon branch `dev/<sha>` from production, migrates it, and
  deletes older `dev/*` after success. Never `db:push` into that branch — the same deploy's
  migrate then fails with `42P07`. Dev also deletes the accounts in `DEV_RESET_USERS`
  (refuses unless `POLYGLOT_ENV=development`).
- Health gate: every container must reach `healthy` and bot `/readyz` must pass, before
  image pruning. A failure turns the workflow red and leaves the previous image.
- Rollback (VPS, app containers only):
  `cd /opt/polyglot && cat PREVIOUS_RELEASE >> .env && docker compose up -d --remove-orphans`.
  Prune keeps images 7 days; `deploy-monitoring.yml` prunes dangling images only.
- Concurrency: prod `deploy` job and `deploy-monitoring.yml` share `vps-host`; dev uses
  `vps-host-dev`. A newer pending run evicts an older one — an evicted `deploy-monitoring`
  run is lost; re-run it via `workflow_dispatch`. `ci.yml` must never cancel in-progress on
  `master`.
- CI scope (job `scope`, `scripts/ci-scope.mjs`): decides first, then `check`, `integration`
  and `docker-build` start together. A pull request on a green base tests the changed packages
  and their dependents. It builds an image only when its Dockerfile or a package's build setup
  (anything outside `src/`, `public/`, `drizzle/`, `reports-data/`) changed; source that only
  breaks inside an image is caught by `pnpm lint:docker` or by the release build, before the
  server is touched. A `master` push is skipped only when a
  green pull request run recorded exactly its git tree (artifact `tested-<tree>`, kept 7 days).
  Direct pushes, unknown files, manifests, the lockfile (on `master` too: only a full run there
  stores the pnpm cache that pull requests restore), `.github/` and the scope scripts run
  everything; so does a missing answer. A link between packages that `package.json` does not
  show goes into `HIDDEN_LINKS`. Billing rounds each job up to a minute, so add a step before
  adding a job.
- Build cache: the bot's `production` target alone writes `scope=bot`; `migrate` is
  `cache-from` only, and so are all builds in `ci.yml`. `.dockerignore` keeps build output out
  at any depth, so a clean checkout and a built one give the same context and share layers.

## Release notes

- Optional, written only when asked for, into `@docs/releases/unreleased/<lang>.md`, one friendly line per
  required language (`@docs/releases/README.md` is the format; `languages.json` is what CI
  enforces). They ship **inside the bot image**, so a release announces exactly what its
  own commit carried — nothing travels through the environment but `RELEASE_ID`.
- **A deploy announces nothing.** Releases go out several times a day; what reaches people
  is chosen by hand in the admin panel (📣 Release notes → send), which writes a
  `release_announcement_jobs` row. The bot polls that queue every 10s and sends, because it
  is the only service holding `BOT_TOKEN`. Audience: `admin` and `tester`.
- Dedup is per **note**, not per deploy: `release_announcement_deliveries.release_id` holds
  `note:<hash of the English text>`, so a release that adds nothing announces nothing, and
  editing an English bullet mints a new id and re-announces it.
- A note that does not fit Telegram's 4096 chars stays pending instead of being recorded —
  the queue drains over the next releases rather than losing anything.

## Migrations

- **Expand/contract.** Migrations run before new containers start, so old code runs on the
  new schema and rollback depends on it. Never drop, rename or tighten anything deployed
  code still uses: add → switch reads → contract in a later release.
- `meta/_journal.json` is the apply order, not filenames. Never renumber applied files; a
  `.sql` absent from the journal never runs.
- Never squash history without rewriting seed migrations from the current `schema.ts`.
- `pnpm db:check` validates the journal only — not drift, never connects. Drift is caught
  by CI's `Schema drift` step.

## Data changes ride the deploy

A change that repairs or backfills rows is done when it applies itself to both databases
without anyone running anything.

1. A compiled CLI `apps/bot/src/<name>.cli.ts` (listed in `knip.json` entries), invoked in
   `deploy.yml` after the seed with
   `docker compose run --rm --no-deps bot node apps/bot/dist/<name>.cli.js`. Never a
   `pnpm` script run from a laptop.
2. Unconditional — never gated on `DEPLOY_ENV`. Develop rehearses what master runs.
3. Idempotent in the data (a predicate that stops matching, `onConflictDoNothing`), never a
   marker table or flag. It re-runs every deploy.
4. Additive and safe against the old image still serving.
5. Proved in `packages/adapters/db/src/__tests__/*.integration.test.ts`: what it restores,
   what it leaves alone, and that a second run writes nothing.
6. Removal condition written in the file header and the release note.

Live one-offs and when they die:

- `backfill-progress-months.cli.ts` (goal-ladder months) — remove with its `deploy.yml`
  step and `packages/adapters/db/src/progress-backfill.ts` on 2027-03-01 or one week after
  the first master deploy that carried it, whichever is later.
- `backfill-default-dictionary-names.cli.ts` (main dictionaries still called "My Words") —
  remove with its `deploy.yml` step and
  `packages/adapters/db/src/default-dictionary-name-backfill.ts` on 2027-03-01 or one week
  after the first master deploy that carried it, whichever is later.

## Host provisioning — `deploy/ansible/site.yml`

- `pnpm ansible` (prod, `.env.prod`) / `pnpm ansible:dev` (`.env.dev`). Requires `VPS_HOST`,
  `VPS_USER`, `VPS_SSH_KEY` (a path). Read the printed `[env] user@host` — the env file is
  the only thing selecting the host.
- Configures UFW, Docker, nginx, certbot. Each vhost is gated by its domain var (admin needs
  both `ADMIN_PANEL_DOMAIN` and `ADMIN_API_DOMAIN`; the learner web app needs `LEARN_DOMAIN`;
  TLS needs `ACME_EMAIL`).
- Apply to dev first. Production only on an explicit, separate user request. Confirm DNS
  resolves first — certbot failures burn Let's Encrypt quota.
- Changed `deploy/ansible/**` or nginx → dormant until re-applied; say so. App-only changes
  never need Ansible.
- Monitoring images are pinned by patch tag; bump deliberately after reading release notes.
- No CSP header (it breaks the admin SPA and Grafana); ciphers/protocols live in the
  per-server snippet, not http context (duplicate-directive error).

## Secrets

- **Values live in 1Password**, one item per project: `op://Local-Mac/polyglot/<KEY>` for
  `.env`, `op://Production-Polyglot/polyglot/<KEY>` for `.env.prod`. A secret in those files is
  that reference; run anything that needs it through `op run --env-file=<file> -- <command>`.
  `scripts/lib/load-env-file.sh` does not override the environment and reads an unresolved
  reference as missing. Never write a secret value back into a `.env*` file.
- `Local-Mac` is shared by all projects. Production has one vault per project, because 1Password
  grants a service account a whole vault: one project's deploy must not read another's keys.
- **Production deploys read `Production-Polyglot`** through a read-only service account. Its token,
  `OP_SERVICE_ACCOUNT_TOKEN`, is in the `production` GitHub environment, which admits `master`
  only. A value changed in 1Password reaches the server on the next deploy. A new required key
  needs a field in the item and a line in the workflow's `Load secrets from 1Password` step.
- Dev (paused) still reads the GitHub environment `development`: `gh secret set <NAME> --env
  development` with the value on stdin, or `scripts/sync-dev-secrets.sh` for the whole set.
- Ansible reads plain values from `.env.prod`, never from GitHub: `VPS_HOST`, `VPS_USER`,
  `VPS_SSH_PORT`, `VPS_SSH_KEY` (a path; `DEPLOY_USER_SSH_KEY` defaults to its `.pub`),
  `ACME_EMAIL`, `ADMIN_PANEL_DOMAIN`, `ADMIN_API_DOMAIN`, `GRAFANA_DOMAIN`, `LANDING_DOMAIN`,
  `LANDING_WWW_DOMAIN`, `LEARN_DOMAIN`. A missing domain is skipped without an error. A variable
  exported in the shell wins over the file.
- Learner web app (dormant): `deploy.yml` always builds `polyglot-web-api`; the `web-api`
  service runs only with `COMPOSE_PROFILES=learn`. Set GitHub vars `COMPOSE_PROFILES`,
  `WEB_APP_ORIGIN` and secret `WEB_JWT_SECRET` (per environment) to turn it on.
- `VPS_SSH_KEY` is a path in `.env.prod`. The workflow uses the key contents from the field
  `DEPLOY_SSH_PRIVATE_KEY`, and the user from `DEPLOY_SSH_USER` (`deploy`, never `root`).

## Breaking web releases

Phones keep the site's pages and may open an old copy long after a deploy. An ordinary release is offered
("Update") only while the page on screen runs other bundles than the saved new build (`lib/new-build.ts` compares
their hashes), so a backend-only deploy shows nothing; ignored, it applies at the next start of the app. When a saved page cannot work with the new server, raise `WEB_RELEASE`
(`packages/core/src/modules/web-release.ts`) in the same change: every older page closes behind "Update" at its
next request. Raise it when a route or a field the site uses is removed or changes meaning, or when the old page
is itself a trap (a broken sign-in); not for new features. Pages built before this check existed (24 Dec 2026)
do not know it. The sign-in page needs no press: the new service worker reloads it when nothing else is open.
