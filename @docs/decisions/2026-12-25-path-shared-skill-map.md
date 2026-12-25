# The Path follows one shared map of skills

**Date:** 2026-12-25 · **Status:** accepted

## Context

The Path (Task 100) had a goal, stages and a daily session, but nothing said what to teach and in what order.

## Decision

One map of skills, the same for every learner: a level has four stages, a stage has four steps, a step is one skill.
AI picks the words and exercises for a step; it never changes the order. The draft map is in
`@docs/tasks/100-learning-path.md` §8.

- A shared order makes progress checkable: two learners on one step have shown the same skill.
- The map has to be written and proofread for each level, and its grammar for each language.

## Rejected

- **A personal plan written by AI for each learner:** the owner called it excessive; plans could not be compared, and
  their quality would be hard to check.
