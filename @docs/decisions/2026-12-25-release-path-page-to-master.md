# The joined Path page is released straight to master

**Date:** 2026-12-25 · **Status:** accepted

## Context

The joined Path and Progress page, the new mix of the level test and the study-day achievements were built and tested.
Build, lint, unit and integration tests and the visual audit in both engines were green after merging `master`.
`pnpm db:push` was not run; the integration lane applied migration 0110 to a clean Postgres.

## Decision

Release to `master` at once, with migration 0110. The owner said yes after hearing what reaches whom: the simpler
Progress and the achievements reach everyone, the plan only admins and testers.

## Rejected

- **`develop` first:** the owner chose `master`.

## Breaks if

Learners miss the old Progress charts, which are gone for everyone. Not checked: a real phone, and a native reading of
the Kazakh texts.
