# Achievements count days of study in all

**Decision:** 3, 7, 14, 30 and 60 days of study in all, not in a row, earn an achievement. It is announced inside the web app, at the first opening after 8:00 on the learner's clock the next day. The days are kept in `study_days`.

**Why:** The owner asked for light achievements that greet in the morning, in the app and not in Telegram. ADR 0002 rules out streaks and losses.

**Based on:** The rewards, their pictures and the strip already exist (verified). `momentum_events` is pruned after 90 days (verified), so the days need a table.

**Rejected:** Days in a row. A scheduler job at 8:00: it would wake the database for people who are not there. Telegram.

**Breaks if:** The owner expects a system notification with the app closed: that is not sent.
