# Learning content is presets, added by migration

**Date:** 2026-12-25 · **Status:** accepted

## Context

The big Path needs hundreds of lessons a language (Task 102). They must be exact, and a lesson must open at once.

## Decision

The model used for development writes lessons, topics and tasks as presets during the work. Separate subagents solve them
blind, a native reader confirms them. They reach the database by migration, in batches by ability or stage of one language.
A correction is a new migration; ids never change.

## Rejected

- **A script that calls paid models by API:** a second pipeline to pay for and keep up.
- **Lessons made for the learner live:** slow, costly, and nobody has checked them.

## Breaks if

The author and the blind solvers are the same model, so they can share a wrong belief: the source for each rule and the
native reader are the only guard. A wrong lesson stays live until the next deploy.
