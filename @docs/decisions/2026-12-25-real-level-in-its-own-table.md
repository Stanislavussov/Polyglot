# The learner's real level has its own table

**Date:** 2026-12-25
**Task:** 100, slice 2

**Decision.** Each finished level test is a new row in `placement_results`: language, the two levels the learner stands
between, the answers and the ids of the missed questions. The latest row for a language is the real level.

**Why.** The Path has to show movement, so earlier results are kept. `user_learning_languages.proficiency_level` stays
what it is: the level the learner wants to reach.

**Based on.** Verified: `proficiency_level` is read as the goal by videos, articles, games and the mentor.

**Rejected.** A second column beside the goal: it keeps no history. Changing the meaning of `proficiency_level`: every
reader above would silently change.

**Breaks if** a question is reordered in `placement/questions.ts`: the stored ids would then name other sentences.
