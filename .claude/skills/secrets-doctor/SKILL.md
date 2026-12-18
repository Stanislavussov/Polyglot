---
name: secrets-doctor
description: Audit Polyglot's keys by NAME across local .env files, GitHub secrets/variables (repo + environments), Infisical, and every reader in the repo — finds orphans, gaps and duplicates. Use for "check keys/secrets", "секреты", "ревизия ключей", before enabling Infisical→GitHub sync, or after adding/removing an env var.
---

# Secrets doctor

Run `.claude/skills/secrets-doctor/doctor.sh` from the repo root. It prints names only.
Never print, echo, or cat a secret value — not in output, logs, or chat.

## Read the report

| Finding | Meaning | Action |
|---|---|---|
| `readers: NONE` | stored, nothing reads it | orphan → propose delete |
| GitHub secret no workflow reads | CI never uses it | check readers: Ansible/local only → keep in Infisical, delete from GitHub |
| read by workflow, stored nowhere | feature silently off | fine only when intentional (COMGATE_*, VAPID_* until configured) |
| same name as secret and var | workflow reads one, other is dead | delete the one the workflow does not reference |

## Where keys belong

| Consumer | Source |
|---|---|
| `deploy.yml` / `deploy-monitoring.yml` | GitHub secrets/vars (`production` / `development` env or repo level) |
| `pnpm ansible` / `ansible:dev` (local only, CI never runs Ansible) | `.env.prod` / `.env.dev`, or `infisical run --env=prod` |
| local dev, CLIs | `.env`, or `infisical run --env=dev` (`.infisical.yaml`, EU region) |

Gotcha: Infisical CLI `secrets delete` defaults to the personal override and answers 404 —
use `infisical secrets-manager secrets delete KEY --env dev --type shared --yes`.

Gotcha: `VPS_SSH_KEY` is a key **path** locally but key **contents** in GitHub.

## Before deleting

0. Check `@docs/agents/deployment.md` → Secrets: it requires the Ansible infra vars
   (`VPS_*`, `DEPLOY_USER_SSH_KEY`, `ACME_EMAIL`, `*_DOMAIN`) to stay in GitHub even though
   no workflow reads them. "No reader" there is by design — keep them unless that rule changes.
1. Re-grep the key over the whole repo, tests and docs included, (`.github`, `deploy`, `scripts`, `apps`, `packages`, `.mcp.json`).
2. Confirm the value exists somewhere else — GitHub never returns a secret value, so a
   GitHub-only secret is lost on delete. Name such keys to the user first.
3. Deleting is irreversible: list exactly what goes and get the user's approval.
