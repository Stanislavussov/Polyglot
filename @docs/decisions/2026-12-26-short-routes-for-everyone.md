# Short routes are open to everyone, the Ascent is not

**Decision:** The short routes are a feature of their own, `shortRoute`, open to every plan; the Ascent (`path`) stays with testers.
A learner without the Ascent chooses between a short route and studying freely, and never reads the word "Ascent": the page, the
menu, the bar and the tab are called "Short route". At the end of a route they take another one or study freely.

**Why:** The owner (2026-12-26): "Open the short ones for everyone". They asked for the short ones alone, so the goal, the
climb with friends, the summaries by the model and the level test in the bot stay as they were.

**How it is held:** A route of the API that both need names the second feature (`or` in `route-features.ts`) and the use is
counted under the one that let the learner in. Nobody is put on a plan: until they choose, the menu says Progress and
no bar goes over the site. The invitation is on the start page until it is put away, and always on Progress.

**Costs:** No call to a model is new. The words of a day come from the word picker and scenes from the mentor, each under the limits it
already has; a plan without the mentor has a day without a scene. The summaries, which are free of any limit, are refused.

**Rejected:**

- Opening `path` to all in the admin panel: it opens the whole Ascent.
- "Go on to the Ascent" at the end, shown locked: it would promise what nobody can buy yet.

**Known gaps:** The bot alone cannot start a route: it is chosen on the site, and the bot then sends its reminders. Whoever walked a route
gets the Ascent with everything counted once `path` is opened to them.

**Breaks if:** `path` is opened to all: then `shortRoute` decides nothing but the tile, and can be folded back into it.
