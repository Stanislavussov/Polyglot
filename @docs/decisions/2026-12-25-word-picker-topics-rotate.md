# Word picker topics rotate and wear icons

**Date:** 2026-12-25 · **Status:** accepted

## Context

`/learn/pick/` listed all fourteen topics at once, in one fixed order, each with an emoji. The owner asked for icons in
place of the emoji and for topics that change.

## Decision

- Six topics at a time; "Other topics" deals the next six and goes round.
- The server sets the order (`rotateTopics`): never opened, then opened over a week ago, then this week's. It is
  seeded by learner and UTC day, so a reload moves nothing and tomorrow brings others.
- Six new topics meant to intrigue (words with a dark past, words that contradict themselves and so on), beside the
  fourteen. The owner found everyday ones (housing, work, doctors) too trivial, so the word picker part of Task 88 is off.
- A topic is offered only for the languages with enough real material (`learningLangs`), so the model need not invent.
- "Words with a dark past" takes its words from a list checked against dictionaries (`curated-words.ts`), English only for
  now; the model just translates them. Asked to pick by itself, it told the legend of salary paid in salt as a fact.
- The icon is chosen by the topic's slug in `lib/topic-icons.ts`. The emoji stays in the database for the bot.

## Rejected

- A random order on every load: topics would jump under the finger.
- An icon column in the database: a migration and a picker in the admin panel for fourteen icons.

- Forbidding invented origins in the prompt: tried on the live model, it did not help.

## Breaks if

The admin panel offers "Words with a dark past" for a language that has no list: the model picks there again.

A topic is added in the admin panel and nobody lists its slug in `lib/topic-icons.ts`: it wears the page's general icon.
