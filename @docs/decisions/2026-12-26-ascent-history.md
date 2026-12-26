# The Ascent keeps its history

**Decision:** The page "History", opened from the plan, shows the climb day by day from the day the first level was found:
the words repeated, saved and learnt by name, in the language of the plan, each scene with its whole talk and what is better said,
steps ticked by hand, summaries of the week and the month, and level tests. It loads a month at a time.
A past day can be gone through again: its words as cards (`/review/?day=…&lang=…`), its scenes from the first line.

**Why:** The owner (2026-12-26): "we wanted the history of the whole Ascent to be available, so that one can look at the
results of everything done". And earlier that day: "to group the words gone through on the Ascent, so that one can look back
at what we studied", "that is, to be able to restore the lesson, a snapshot of it".

**Based on:** The owner's words. The day as the unit, the folded rows and the months are our choice.

**Rejected:**

- Totals, charts or a comparison of weeks: the Ascent does not grade (see `2026-12-26-ascent-plan-corrects-itself.md`).
- Replaying a day as one guided run: the plan of today is the only thing that leads; a past day has two plain buttons.
- A copy of the words in the journal: `word_review_log` and the dictionary already know them, so the past is there too.
- Games and lessons outside the plan: the words they moved are counted, the rest is not the climb.

**Known gap:** Scenes, ticks and summaries are kept from the day this shipped; nothing recorded them before. The talk of a scene is kept from the
release after that one; earlier scenes show only what was said for each aim.

**Breaks if:** People look for the talk itself, or the words of a day grow past what one fold can hold.
