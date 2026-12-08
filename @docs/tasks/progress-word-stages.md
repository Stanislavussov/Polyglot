# Progress that shows learning: word stages, session summary, an honest gift

Owner feedback (2026-12-08): "opened one message and supposedly learned nothing" — the
Progress screen measured attendance (points, active days, counted months), and its only
learning number, *in long-term memory*, needs ~22 days to move off zero.

## Behaviour spec

### Word stages (core, `modules/srs/word-stage.ts`)

Every saved word sits on one of four stages, read from its SM-2 state:

| Stage | Rule | Reached with "good" ratings |
|---|---|---|
| `new` | never rated (`reviewCount = 0`) | on save |
| `learning` | rated, interval < 6 days | first recall |
| `known` | 6 ≤ interval < 21 | second recall, next day |
| `mature` | interval ≥ 21 (`MATURE_INTERVAL_DAYS`) | fourth recall, ~3 weeks |

- An entry with several language rows takes its strongest row (the deck rates the entry once).
- The four counts always add up to the dictionary's word count.
- **Stage-up:** a rating moves a word up when it is a recall (`good`/`easy`) and some row ends
  on a higher stage than it started. The entry reports the highest stage reached. A forgotten
  word (`again`) never counts as moving up, even from `new`; practice-ahead that SM-2 declines
  to reschedule moves nothing.

### Progress screen (bot `/progress`, web Progress)

- Shows the four stage counts. Replaces the lone "in long-term memory" number.
- Web: the "going well" list praises words already *known* (known + mature), not only mature.

### Session summary

- Bot: the Cards finish screen adds one line naming how many words moved up and to which
  stage, after the existing "cards · recalled" line. No line when nothing moved.
- Web: the review deck is endless, so each rating that moves a word up says so in place
  (`role="status"`), and a running tally of this visit (cards, recalled, moved up) sits under
  the title once a card is rated.
- `POST /api/review/:entryId` returns `stageUp: WordStage | null` beside the next card.

### Honest gift

- The ladder reward goes only to learners who spent the cycle mostly on Plus/Pro
  (`longestHeldPlan`). The web path showed "+30 days Plus" to everyone.
- `ProgressView.gift` is the plan the learner's active subscription would earn
  (`plus`/`pro`; `null` on Free or a trial). With a gift the chip names its plan and days;
  without one it says the gift is for Plus and Pro subscribers.

## Non-goals

No schema change, no new stored state: stages derive from existing SRS columns. No change to
counted months, milestones or reward granting.
