# ── Stage 1: base ─────────────────────────────────────────────────────
FROM node:26.15.1-alpine AS base
RUN npm install -g pnpm@10.14.0
WORKDIR /app

# ── Stage 2: deps ─────────────────────────────────────────────────────
FROM base AS deps

# Copy only files needed for dependency resolution
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/bot/package.json apps/bot/
COPY apps/admin-api/package.json apps/admin-api/
COPY apps/admin/package.json apps/admin/
COPY apps/translation-benchmark/package.json apps/translation-benchmark/
COPY apps/voice-benchmark/package.json apps/voice-benchmark/
COPY apps/extension/package.json apps/extension/
COPY packages/@types/package.json packages/@types/
COPY packages/core/package.json packages/core/
COPY packages/infra/package.json packages/infra/
COPY packages/adapters/ai/package.json packages/adapters/ai/
COPY packages/adapters/db/package.json packages/adapters/db/
COPY packages/adapters/notifications/package.json packages/adapters/notifications/
COPY packages/adapters/youtube/package.json packages/adapters/youtube/
COPY packages/adapters/article/package.json packages/adapters/article/
COPY packages/adapters/wikipedia/package.json packages/adapters/wikipedia/
COPY packages/adapters/payments/package.json packages/adapters/payments/
COPY packages/adapters/mail/package.json packages/adapters/mail/
COPY packages/adapters/auth/package.json packages/adapters/auth/
COPY packages/admin-contracts/package.json packages/admin-contracts/

RUN pnpm install --frozen-lockfile

# ── Stage 3: build ────────────────────────────────────────────────────
FROM deps AS build

# Copy all source code
COPY tsconfig.json ./
COPY apps/ apps/
COPY packages/ packages/

RUN pnpm --filter @polyglot/bot... run build

# ── Stage 4: production ──────────────────────────────────────────────
FROM base AS production

ENV NODE_ENV=production

# Copy lockfile and workspace manifests for prod install
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/bot/package.json apps/bot/
COPY apps/admin-api/package.json apps/admin-api/
COPY apps/admin/package.json apps/admin/
COPY apps/translation-benchmark/package.json apps/translation-benchmark/
COPY apps/voice-benchmark/package.json apps/voice-benchmark/
COPY apps/extension/package.json apps/extension/
COPY packages/@types/package.json packages/@types/
COPY packages/core/package.json packages/core/
COPY packages/infra/package.json packages/infra/
COPY packages/adapters/ai/package.json packages/adapters/ai/
COPY packages/adapters/db/package.json packages/adapters/db/
COPY packages/adapters/notifications/package.json packages/adapters/notifications/
COPY packages/adapters/youtube/package.json packages/adapters/youtube/
COPY packages/adapters/article/package.json packages/adapters/article/
COPY packages/adapters/wikipedia/package.json packages/adapters/wikipedia/
COPY packages/adapters/payments/package.json packages/adapters/payments/
COPY packages/adapters/mail/package.json packages/adapters/mail/
COPY packages/adapters/auth/package.json packages/adapters/auth/
COPY packages/admin-contracts/package.json packages/admin-contracts/

RUN pnpm install --frozen-lockfile --prod

# The release-announcement CLI and /changes read the pending notes from the image
# itself, so what a release announces is exactly what that commit carried.
COPY ["@docs/releases", "@docs/releases"]

# Copy built artifacts from build stage
COPY --from=build /app/apps/bot/dist apps/bot/dist
COPY --from=build /app/packages/core/dist packages/core/dist
COPY --from=build /app/packages/infra/dist packages/infra/dist
COPY --from=build /app/packages/adapters/ai/dist packages/adapters/ai/dist
COPY --from=build /app/packages/adapters/db/dist packages/adapters/db/dist
COPY --from=build /app/packages/adapters/notifications/dist packages/adapters/notifications/dist
COPY --from=build /app/packages/adapters/youtube/dist packages/adapters/youtube/dist
COPY --from=build /app/packages/adapters/payments/dist packages/adapters/payments/dist
COPY --from=build /app/packages/adapters/mail/dist packages/adapters/mail/dist

# Run as non-root
USER node

EXPOSE 9090

# Liveness for autoheal (self-healing Phase 1b): probe /livez, which returns 503
# only on a silently-dead grammY runner (poller stopped, process alive). DB
# liveness was intentionally removed so Neon can auto-suspend between cron
# ticks. The 45s start-period covers the boot window before the runner handle is
# published (already reported healthy in code — belt-and-braces).
# NOTE: the deploy health-gate (.github/workflows/deploy.yml) still probes /readyz
# separately for deploy-readiness; the two signals are intentionally decoupled.
HEALTHCHECK --interval=15s --timeout=5s --start-period=45s --retries=3 \
  CMD wget -qO- http://localhost:9090/livez || exit 1

CMD ["node", "apps/bot/dist/index.js"]

# ── Stage 5: migrate (optional) ──────────────────────────────────────
# Usage: docker compose run --rm migrate
FROM build AS migrate

ENV NODE_ENV=production

# Run migrations as the unprivileged built-in `node` user (Fable T30, F9) rather
# than root. Migrations only read the compiled schema and talk to the DB over the
# network; nothing is written to the image filesystem, and all build artifacts are
# world-readable, so the non-root user has everything it needs.
USER node

CMD ["pnpm", "--filter", "@polyglot/adapter-db", "run", "db:migrate"]
