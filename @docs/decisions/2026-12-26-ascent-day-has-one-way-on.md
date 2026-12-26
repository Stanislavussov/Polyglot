# A day of the Ascent has one way on

**Decision:** A day has at most three parts: repeating, new words, the scene. A part goes on until the plan has its words,
then one screen says it is done, what comes next, and has one button. Cards are only those the plan counts. Left half-way,
the day goes on from the same place on that device. On the plan everything but today is folded.

**Why:** The owner (2026-12-26) finished a round of ten cards and saw "Repeat words: 0 of 10" and a button back to the plan:
the deck had dealt words never recalled, which that part does not count, and nothing said what to do next. They asked for
navigation that leads on in a row, returns to the same place, and for the steps to be thought through again and made simpler.

Later the same day, from a screenshot: the bar of three lines was too fat, so it is one line; a task done is struck through;
another time a day must plan the day anew; "lead the learner, with navigation light enough that they get the tasks done".

**Based on:** The owner's screenshot and a walk through every screen of the day. Not tried with other learners yet.

**Rejected:** Counting every card as repeated: new words would then count twice, as repeated and as learnt. Opening the place
left by itself when the app starts: a learner who came to translate a word would be taken away from it. Keeping the place on
the server: it costs a write at every step, and the plan itself is already shared between devices.

**Breaks if:** Learners want to stop after a few cards and miss the round's end, or look for the steps and topics on the plan
and do not find them folded.

## 2026-12-26, later: the button says what it does, and a part done stays done

The owner saw "Repeat words: 10 of 20" over a button "Continue" and could not tell what to do. The plan now says how many
words are left, and its button names the action.

The figure itself could also move: the day counted what was due at that minute, and words come due by the clock, so a part
finished in the morning opened again by the evening. The day now asks for what was due at its first answer. Whether this is
what happened on the owner's screen is not known.

**Rejected:** Counting everything due until midnight: a word answered before its time is not rescheduled, so it would be
counted as repeated and as due. Counting from the start of the day: whoever studies in the evening would get yesterday's
words a day late.

**Known cost:** one answer early in the day, to a reminder for example, leaves the words due later to the next day. They can
still be reviewed from the menu.

**Then, same day:** each part still to do can be begun by pressing its own line, "not only with the button below" (the owner).
The button stays and leads to the part whose turn it is. A part done is not a link: "Study more" is there once the day is over (since then a random activity, see below).

**And simpler to look at:** "so that there is no noise and just one explicit action" (the owner). The line "Or in a game" under
the button is gone, with the arrows, the joining lines and the lines between the rows below. Games are one tap away in the
menu and their answers count for the day as before. **Known cost:** opened from there a game does not know the day's language
or that it is for new words, as it did from the link; the games still understand such an address (`?path=`).

**The picture follows the learner's clock** (the owner: "a sun by day, a moon by night, and by the season"). The night used to
mean that the day's plan was done; the tent alone says so now, or the sky would contradict the window. The hours of light are
longer in summer (`lib/sky.ts`). **Known limit:** the hemisphere is read from the time zone, from a list of southern ones.

**After the day is done, a random activity** ("study more or a random activity: choose at random", the owner). One button takes
the place of "Practise some more", which always led to the scene: it opens any game, activity or the scene that this learner may open now
(`lib/random-activity.ts`), never the same twice running. Left out: the children's section, and own mistakes, videos and
articles, which may be empty. **Read as:** one button, not two side by side, by the rule of one explicit action.
