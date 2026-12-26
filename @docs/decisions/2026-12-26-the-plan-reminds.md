# The plan reminds the learner once a day, in place of a word

**Decision:** For a learner who has the Ascent, has set out on a plan and has not done the day, the first notification of
the day is "time to study" with what is left and a link to the plan. The later ones, and those of everybody else, stay
words. It goes the learner's own way: Telegram, or push on the installed site.

**Why:** The owner (2026-12-26): send notifications that it is time to study, with a link to the plan. In place of a word
because the learner chose how many messages a day they want; an extra one breaks that choice.

**Rejected:** A schedule of its own: a second set of times to keep, and one more timer that wakes the database.
A message when the day is done: nothing is left to ask for.

**Breaks if:** `WEB_APP_ORIGIN` is not https in the bot's environment: there is no link, so no reminder is sent at all.
