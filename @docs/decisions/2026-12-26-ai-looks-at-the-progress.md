# The AI looks at the progress once a week and may change the plan a little

**Decision:** After three days of study in two weeks, and a week after the last look, the page of the plan asks the server
for one (`POST /api/path/checkup`). The AI gets counts, the words missed most and the kinds of mistakes, and answers with two
short texts and two choices from a list: how much the day asks for, and which practice leads. Both count from the next day.
The learner can keep the plan as it was.

**Why:** The owner (2026-12-26): let the AI sometimes assess the progress and correct the plan. Choices from a list keep the
rules of the day in our code, where they are tested. The next day, because a plan that grows at noon takes back a tick.

**Rejected:** A timer over all learners: it wakes the database and pays for people who are away. A free-form plan by the AI:
nobody could promise that it leads somewhere. Numbers in the text: a learner is not graded (owner, 2026-12-25); a text with
one is asked for again and then dropped.

**Tried on real models (2026-12-26, made-up facts):** naming the ways to practise as the code does made the AI take
"articles" for the part of speech, and it praised skills it knew nothing of; hence `WAYS` and "say only what the facts show".

**Breaks if:** The model of a plan needs more than 4000 tokens to think: the answer is cut off and no look is ever made
(`path.checkup_failed` in the log).
