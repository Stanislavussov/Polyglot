# ADR 0003 — The card template saves itself, and its default shows synonyms and idiom notes

**Status:** accepted · **Date:** 2026-12-23

## Decision

- A user without a template of their own gets synonyms, examples, idiom notes and usage warnings.
  Alternative translations stay off. Saved templates do not change.
- On the website each switch is stored at once; there is no Save button.
- For a word from a learning language, the native-language block may also carry alternatives, an idiom
  note and a warning about the source word, each only when its switch is on.
- The preview is an idiom in the reader's interface language, with "Show more" open.

## Why

The owner reported switches that change nothing. The AI schema allowed only `text` and `synonyms` in the
native block, so three of five switches had no effect when translating into the native language. The preview
hid alternatives in a closed fold and its sample had no idiom note.

## Based on

- The native-block limit: verified in `buildLanguageTranslationSchema`.
- The translate card already keeps room for synonyms while it loads: verified in `TranslateView.vue`.
- Idiom notes and warnings are short and rare, so the added answer time is small: assumed, not measured.

## Rejected

- Everything on by default: alternatives next to synonyms read as the same list twice.
- Keeping Save: an unsaved tick looks like a switch that does not work.
- A sample in each learning language: 46 languages of hand-written text for a settings preview.

## Breaks if

Translation latency grows noticeably after release (`translation_request_timings`, `ai_request_ms` p50), or
the model fills the warning on ordinary words. Then turn `equivalentNote` or `synonyms` off in `DEFAULT_TEMPLATE`.
