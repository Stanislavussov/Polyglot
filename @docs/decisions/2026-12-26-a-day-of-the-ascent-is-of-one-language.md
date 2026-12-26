# A day of the Ascent is of one language

**Decision:** The cards, the games and the counts of a day take only words of the language its plan is for. A word is of
that language when it was saved in it, or in the learner's own language with a translation into it.

**Why:** The owner (2026-12-26) chose one language and was offered saved words of another to learn: the plan was made for a
language, but its words were dealt and counted over the whole dictionary.

**Rejected:** A word with a translation into the language as one of it: a learner of two languages has that on every
card, so nothing would be left out.

**Follows from it:** Words due in another language no longer count towards the day. They wait in Review, opened from
the menu, or in the day of their own language.

**Breaks if:** Learners of two languages want to repeat both within one day of the Ascent.

## 2026-12-26, later: the language holds between the tasks too

**Decision:** What a plan opens is in the language of that plan, and so is what follows it. Other languages may be seen beside
it, but nothing asks for them.

- A card of the day asks for the plan's language alone. A word saved in the learner's own language used to be answered in every
  language they study, the main one first; the others now wait folded below the grades.
- After a finished day the random activity, and the game offered after it, open in the plan's language (`?lang=`, `inPlanLang`).
  A mode with nothing in that language does not come up. The learner's own choice in a game stays as it was.
- Words picked from the menu begin in the plan's language, since the bar of the day counts them.
- A reminder opens the plan it was counted from, not the one last looked at on the device.

**Why:** The owner: "the focus is on one language only, though others may get in as secondary", "so that there is no mix between
the tasks". Each task was already of one language, but on the way to the next one it was lost.

The owner again, the same day: "the tasks must clearly filter the languages and the parts I work with". The parts do: repeating
deals only words recalled before, learning only words never recalled, both of the plan's language (`path.integration.test.ts`);
a set, a deck or a scene left half-way comes back only in its own language.

**Rejected:** Hiding the other languages on the card: they are the learner's own translations, and the owner lets them in as
secondary.

**Known limits:** The grammar check and the mentor have no language to choose: they answer in what the learner writes. Review
opened from the menu still deals every language.
