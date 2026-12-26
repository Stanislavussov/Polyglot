# The Path leads from page to page through the day's plan

**Changed:** where the bar stands and when it goes, by `2026-12-26-path-bar-goes-over-the-site.md`.

**Decision:** Each stage of the day has an address: `/review/?path=en.review`, `/learn/pick/?path=en.words`, a mode of the
current step with `?path=en.practice`. A page opened by it shows one bar above its title (`PathBar`): the link to the
next stage still to do, "Practice done" on the last one, then back to the Path. Any other link drops the bar.
The newcomer's "First steps" gain "Start your plan for the day", ticked when the first stage is opened.

**Why:** The owner (2026-12-25) wants the Path to lead, by the plan of the day. The Path opened a page and left the
learner there: the way on was to go back and press Start again.

The owner asked for the plan in the checklist, not on a screen of the onboarding.

**Based on:** The owner's words in chat. The stage is in the address, so a reload and Back keep it.

**Rejected:** The next stage itself in the address: it goes stale once that stage is done elsewhere. Moving on by itself
when a count is reached: it would interrupt a review.

**Breaks if:** The lessons of Task 102 replace the day's tasks; the bar then leads by lessons or goes. Until then links to
study modes stay on the Path, though `2026-12-25-path-leads-by-itself.md` takes them away in the end.
