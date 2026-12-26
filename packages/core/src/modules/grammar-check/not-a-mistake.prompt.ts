// One list for every check that can accuse a learner: the conversation's cheap model "corrected"
// a correct "Don't you speak Czech?" to "Do you not speak Czech?" on every run (2026-12).
export const NOT_A_MISTAKE_RULE = `A correct sentence is never a mistake because another wording is more neutral, formal, polite, common or expected. These are NOT mistakes:
- a negative question that shows surprise or expects an answer ("Don't you like it?", "Isn't it cold?");
- a contraction or its full form ("don't you" and "do you not");
- a longer or a shorter way to say the same thing ("My name is Tom" and "I'm Tom"), or a word that could be left out;
- one of several correct word orders, tenses, synonyms, or regional variants;
- a sentence that may mean something other than you expected: judge the form, do not guess the intent.
Before you report a fragment, ask: would a careful native speaker call this sentence ungrammatical or the word wrong? If not, leave it out.`;
