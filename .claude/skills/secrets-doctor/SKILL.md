---
name: secrets-doctor
description: Audit Polyglot's keys by NAME across local .env files, GitHub secrets/variables (repo + environments), 1Password, and every reader in the repo — finds orphans, gaps and duplicates. Use for "check keys/secrets", "секреты", "ревизия ключей", or after adding/removing an env var.
---

# Secrets doctor

Run `.claude/skills/secrets-doctor/doctor.sh` from the repo root. It prints names only.
Never print, echo, or cat a secret value — not in output, logs, or chat.

## Read the report

| Finding | Meaning | Action |
|---|---|---|
| `readers: NONE` | stored, nothing reads it | orphan → propose delete |
| GitHub secret no workflow reads | CI never uses it | check readers: Ansible/local only → keep in 1Password, delete from GitHub |
| read by workflow, stored nowhere | feature silently off | fine only when intentional (COMGATE_*, VAPID_* until configured) |
| same name as secret and var | workflow reads one, other is dead | delete the one the workflow does not reference |

## Where keys belong

| Consumer | Source |
|---|---|
| `deploy.yml` / `deploy-monitoring.yml` | production: 1Password `Production-Polyglot` via `OP_SERVICE_ACCOUNT_TOKEN`; vars and optional COMGATE_*/VAPID_* keys: GitHub; development (paused): GitHub environment |
| `pnpm ansible` / `ansible:dev` (local only, CI never runs Ansible) | `op run --env-file=.env.prod -- <cmd>` |
| local dev, CLIs | `op run --env-file=.env -- <cmd>` (vault `Local-Mac`) |

Gotcha: `.env.prod` is not proof of what production runs — it once held the test bot's token.
Compare with the server before trusting a value.

Gotcha: `VPS_SSH_KEY` is a key **path** locally; the deploy uses the contents in `DEPLOY_SSH_PRIVATE_KEY`.

## Before deleting

0. Delete a GitHub secret only after a successful deploy that read the key from 1Password.
1. Re-grep the key over the whole repo, tests and docs included, (`.github`, `deploy`, `scripts`, `apps`, `packages`, `.mcp.json`).
2. Confirm the value exists somewhere else — GitHub never returns a secret value, so a
   GitHub-only secret is lost on delete. Name such keys to the user first.
3. Deleting is irreversible: list exactly what goes and get the user's approval.
