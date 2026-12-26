# Task 94 — Browser extension: quick translation and saving words from any page

**Status:** built on 2026-12-23, merged to `master`; not published in any store · **Date:** 2026-12-23

## Goal

A learner reads a page, selects a word, sees a very short translation at once, and can save the
word to their Polyglot dictionary without leaving the page. For every browser where it is possible.

## Decided by the owner

- **The first request is not the website's translation.** It is a separate, lighter one: only the
  translation into the learner's chosen languages. The first, most fitting word, perhaps a synonym.
- **Very short and cheap,** because one person may translate many words while reading.
- All browsers that allow it.

## The two steps

| | 1. Look | 2. Save |
|---|---|---|
| When | the learner selects a word and asks for it | the learner taps **Save** |
| What they get | word → one short translation per language, at most one or two synonyms | the word is in the dictionary |
| Left out | examples, explanations, usage notes, meanings list, etymology, audio | — |
| Cost | as low as possible | open question 1 |

## Requirements for the light request

- A route and a prompt of its own. The full `POST /api/translate` stays as it is.
- The answer is a small fixed structure with a hard output limit, not a cut-down full card.
- Ideas for keeping it cheap, to compare when work starts: answer from the learner's own dictionary
  or an earlier translation before calling the AI; share answers for the same word and language pair
  between learners; the cheapest model that is good enough; one call for all languages.
- Cost and speed are measured before release, against the full translation.
- It needs its own limit, so that heavy reading neither uses up the learner's normal translations
  nor runs up an unlimited bill.

## Proposed, not yet confirmed by the owner

- **How it opens:** right-click → "Polyglot", or a keyboard shortcut; a small card appears next to the
  text. The toolbar button opens a window with a text field, for phones and for pages where an
  extension may not run. This way the extension does not need permission to read every site.
- **Sign-in:** "Connect" opens a page on the website, one button there. The extension gets a token of
  its own that allows only quick translation and saving. The website's session cookie stays closed to
  it, and the page being read never sees the token.
- **Browsers:** one code base. One build for Chrome, Edge, Brave, Opera, Vivaldi and Yandex Browser,
  one for Firefox, one for Safari. Chrome on phones has no extensions.
- **Stores:** publishing needs the owner's developer accounts. Fees and rules are to be checked then.

## Built as

The suggestions above were taken as they stand; the owner has not confirmed them one by one.

1. **Save** makes the full card, once. It counts as one normal translation.
2. **Languages:** a foreign word shows only the native language; a word in the native language shows
   all languages being learned.
3. **Quick translations a day** (AI answers only; repeated words are free): Free 30, Plus 150,
   Pro 300. Decided by the owner on 2026-12-23. Changed in `system_settings`, row `quick_lookup`.
4. **Words and short phrases** up to 60 characters; a sentence is sent to the website.
5. **Listening** on demand: a speaker beside a word in a language being learned. It follows the plan's
   pronunciation rule, as on the website. Asked for by the owner on 2026-12-23.
6. **No triggers in the extension** (the owner, 2026-12-23): it does not prompt the learner by itself,
   for example to start learning the language of a word they saved.

## The card shows more than a translation (owner, 2026-12-23)

1. **Sections:** meaning, what it is, etymology, synonyms, examples, usage. The learner sets each to at once,
   in the "⋯" menu or off, and their order, on `/extension/`; a small gear beside the close cross opens it.
   Few buttons: only "⋯" stands beside Save, and it unfolds the rest.
2. **Wikipedia, not only AI:** "What is it?" uses the article and links to it.
3. **The sentence around the word** is sent, so that the answer fits the text.

4. **History:** the toolbar window lists the last 200 words with a link to the sentence on its page, also when the
   translation failed. Kept in the browser only; disconnecting clears it.

Taken without asking, to be confirmed: etymology stays on Plus and Pro as on the full card; sections share the
quick-translation allowance (`@docs/decisions/2026-12-23-extension-card-sections.md`).

Not built: using the extension without choosing a language to learn (sign-up requires one).

## Measured

The numbers are for a lookup without a sentence. Sections and lookups with a sentence are not measured yet.

On 2026-12-23, 12 words, the same model (`google/gemini-3.1-flash-lite`):

| | Median time | Cost per 1000 words | Output tokens |
|---|---:|---:|---:|
| Quick lookup | 1.2 s | $0.97 | 87 |
| Full card | 3.5 s | $11.03 | 755 |

At the daily numbers above, a learner who uses up every answer all month costs at most about
$0.9 (Free), $4.4 (Plus) or $8.8 (Pro).

Rerun: `pnpm --filter @polyglot/translation-benchmark quick-lookup-cost`.

A word that several languages share (Czech "most", German "Gift") was read correctly with the page's
language given. Typed into the toolbar window there is no such hint, and the language is a guess.

## Left before release

- Look at real AI answers for each section and measure their cost, then check the allowance still fits.
- Try the right-click and the shortcut by hand in Chrome, Firefox and Safari: the automated browser
  test covered Chromium only, with site access granted instead of `activeTab`.
- A release note when the extension is available to learners.

## Publishing

The owner put this aside on 2026-12-23 and lifted that the same day: **publish in the Chrome Web Store now.**

1. Website and API are live (PR #201).
2. Privacy policy at `polyglot.monster/privacy/`: the store requires one. Keep it true when stored data changes.
3. Package: `pnpm --filter @polyglot/extension package` → `dist/polyglot-chrome.zip`.
4. Everything for the store page is in `apps/extension/store/`. The owner uploads it from their developer account.
5. After approval put the store link into `apps/web/src/lib/extension-store.ts`. Until then the website shows
   no menu item and no install page, and the landing page (since 2026-12-25) says "Coming soon". Add the release note in that change.
6. Other stores (Firefox, Edge, Safari) come later.
