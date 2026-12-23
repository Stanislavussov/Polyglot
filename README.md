<p align="center">
  <img src="apps/landing/public/images/logo.png" alt="Polyglot Monster" width="140">
</p>

<h1 align="center">Polyglot Monster</h1>

<p align="center">
  <strong>Learn a phrase once. Remember it everywhere.</strong><br>
  An AI language companion for people who learn more than one language at a time.
</p>

<p align="center">
  <a href="https://polyglot.monster">Website</a> ·
  <a href="https://learn.polyglot.monster">Web app</a> ·
  <a href="https://t.me/polyglot_lang_ai_bot">Telegram bot</a>
</p>

---

## The problem

Millions of people live in more than one foreign language. Someone who has moved abroad needs the
local language for the landlord and the doctor, and English for work. Most learning tools assume one
language at a time, so these people:

- look up the same word again and again, once per language;
- know a word in one language and lose it in another;
- get a translation, but not whether it is polite, formal or slang;
- reach a comfortable level and stop moving forward.

## What we do

Send a word, a phrase or a sentence. Polyglot Monster returns it **in every language you are
learning, on one card**: meaning, synonyms, examples, level and tone. Save what matters, and it comes
back for review before you forget it.

One habit replaces a translator, a dictionary, a flash-card app and a grammar helper.

## Who it is for

| | What they need |
|---|---|
| **People who moved abroad** | The local language and English side by side, beyond survival phrases |
| **Professionals** | The vocabulary of their job, in the right tone, in every language their team speaks |
| **Exam takers** | Focused word lists and a clear view of what they already know |
| **Curious learners** | Words from the videos, articles and conversations they already enjoy |

## What people can do with it

| Goal | How the product helps |
|---|---|
| **Understand** | One request, all your languages; other meanings, slang and word origins |
| **Remember** | Personal dictionaries, spaced review, reminders in Telegram or on the phone |
| **Learn from real life** | Useful words and phrases from YouTube videos and articles |
| **Speak and write** | Live conversation with an AI tutor, grammar check with the rule explained, voice input |
| **Get more from lessons** | Follows a lesson with a human teacher, then shows mistakes and new words |
| **See progress** | Every word moves from new to long-term memory, and you can watch it happen |

Eleven languages: English, Russian, Czech, German, French, Spanish, Italian, Portuguese, Ukrainian,
Polish and Kazakh.

## Why it is different

- **Built for several languages at once.** This is the starting point of the product, not an add-on.
- **Teaches when to use a word,** not only what it means: tone and level are on the card.
- **Lives where people already are.** Telegram for a quick question, the web app for a longer session,
  one account and one dictionary for both.
- **Learning starts from the user's own words,** not from a fixed course.

## Business model

The product is free to start. Paid plans open what helps a regular learner most.

| Plan | For whom | What it adds |
|---|---|---|
| **Free** | Trying it out | Translation cards, dictionary, review and a daily grammar check allowance |
| **Plus** | Learning every week | Unlimited translations, AI mentor, deeper word explanations, video vocabulary |
| **Pro** | Learning every day | Everything in Plus with higher limits, plus pronunciation, voice input and teacher lessons |

Current prices and limits are on the Plans page of the [web app](https://learn.polyglot.monster).

## Status

The bot and the web app are live and updated continuously. What changed for users is written in plain
language in the [release notes](@docs/releases/unreleased/en.md).

## For developers

TypeScript monorepo: Telegram bot, web app, landing page and admin panel on one shared core.

```bash
pnpm install
cp .env.example .env    # names of the settings; secrets stay in 1Password
op run --env-file=.env -- pnpm bot
```

Start with [AGENTS.md](AGENTS.md) for the rules of the repository, then
[architecture](@docs/agents/architecture.md) and [deployment](@docs/agents/deployment.md).
