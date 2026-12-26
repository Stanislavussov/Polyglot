# Observability Rules

Logs: stdout → promtail → self-hosted Loki → Grafana (`deploy/monitoring/`).

## Every record carries a trace and an event

- **Trace.** Each unit of work starting outside the process (Telegram update, scheduler
  tick, notification delivery, cron sweep) opens a trace via `AsyncLocalStorage`
  (`packages/core/src/observability/trace-context.ts`); the pino `mixin` stamps it on every
  record. A new background job must wrap itself in `runWithTrace` with a `jobName`.
- **Event.** Use `logEvent(name, fields, level)`, never `logger.*`. Names are
  `<area>.<subject>.<outcome>`. `tracedOperation(name, fields, fn)` emits
  started/finished/failed with duration. `logEvent` never throws.

Debug path: filter `| json | telegramId="…"` → find the failing action → filter by its
`traceId`.

## Adding a log line

1. Reuse or extend the vocabulary below, and add new names to the table.
2. Pass only event-specific fields; identity comes from the trace.
3. Log the outcome, not the intent — `handler.finished` already records the tap.
4. Log sizes and ids, never whole sessions, decks or translation maps.
5. Anything emitted more than once per user action, or purely forensic, is `debug`.
   `*.started` is always `debug` (a dangling start at debug = a hang).
6. Register commands/callbacks through `onCommand`/`onCallback` in `bot-factory.ts` — they
   log automatically.

User message text is deliberately not redacted (only `username`/`password` are); Loki
retention is the control bounding it — check it before widening what is logged.

## Event vocabulary

| Area | Events |
|---|---|
| Update | `update.received`, `.finished`, `.failed`, `.unhandled` |
| Handlers | `handler.started` (debug), `.finished`, `.failed` |
| Routing | `mode_router.routed`, `.rejected`, `.idle_fallback` |
| Path | `path.scene` (`skill`, `lang`, `lines`, `done`: all three aims), `.scene_failed` (`skill`), `.advice` (`lang`, `focus`, `minutes`, `offered`: another pace or null), `.month` (`lang`), `.together` (`outcome`: asked, together or full; `byLink`), `.advice_failed` (`lang`, `span`: week or month) |
| Mentor | `mentor.idle_prompt_shown` (`idleMs`), `.idle_prompt_choice` (`stay` \| `translate` \| `stale`) |
| Report mail | `report_mail.failed` (`issueId`) |
| Grammar check | `grammar_check.completed` (`language`, `issues`), `.unsupported_language` (`detectedLanguage`), `.failed`, `.reply_failed` |
| Live conversation | `conversation.started`, `.ended`, `.open_failed`, `.turn_failed`, `.reply_failed`, `.help_failed`, `.review_failed`, `.voice_sample_failed` (`voice`, `lang`), `.turn_timing` (`lang`, `audioSec`, `sttMs`, `decidedMs` — from upload to the decision to answer or wait, `outcome`: `answer` \| `may_go_on` \| `wait`, `lateRepair`), `.transcript_repair` (`outcome`: `kept` \| `repaired` \| `refused` \| `failed`, `lang`, `ms`, `kinds` — name/misheard/native per applied fix, `refusedFor` — why each other fix was refused), `.mistake_verify` (`outcome`: `checked` \| `failed`, `lang`, `reported`, `confirmed`, `ms`) |
| Telegram | `telegram.api.call`, `.body` (debug), `.failed` |
| Session | `session.loaded`/`.saved`/`.miss` (debug), `.repaired`, `.reset`, `.deleted` |
| Translation | `translation.language_detected`, `.direction_resolved`, `.completed`, `.failed`, `.clarification_requested`, `.quick_answer.completed` (`outcome`: `shown` \| `none` \| `late` \| `withheld`, `ms`), `.quick_answer.failed` |
| Pipeline | `translation.pipeline.started`, `.sense_anchored` (debug), `.generation_failed`, `.validation_failed`, `.needs_review`, `.judge_failed`, `.judge_timed_out`, `.repair_*` |
| AI | `ai.request.completed`, `.failed` (`budgetMs`, `timedOut`) |
| AI credit | `ai.credit.polled`, `.unlimited`, `.poll_failed`, `.poll_disabled`, `.scheduled`, `.schedule_duplicate_ignored`, `.poll_stopped` |
| Callbacks | `callback.stale` (`action`, `recovered`) — for every stale-state guard |
| Vocabulary | `vocabulary.saved`, `.save_skipped`, `.save_failed`, `.details_failed` (`entryId`, `part`), `.removed`, `.restored` (`surface`: `card` \| `notification` \| `flashcard` \| `dictionary`) |
| Dictionary | `dictionary.created`, `.renamed`, `.deleted`, `.entry_added`, `.entry_moved`, `.entry_removed`, `.searched`, `.translate_failed` |
| Onboarding | `onboarding.started`, `.screen_rendered`, `.native_lang_selected`, `.learning_lang_confirmed`, `.languages_done`, `.completed`, `.demo_failed`, `.gate_redirected` (`kind`), on the web also `.words_dealt` (`words`), `.word_saved` (`entryId`), `.offer_shown` (`plan`) |
| Settings | `settings.native_lang_changed`, `.interface_lang_changed`, `.learning_lang_added`/`_removed`, `.notifications_toggled`, `.notification_*_changed`, `.timezone_changed` |
| Words between friends (web) | `shared_word.sent`, `shared_word.link_made`, `shared_word.taken` (from a link), `shared_word.saved`, `shared_word.translate_failed` |
| Shared dictionaries | `shared_dictionary.invited`, `.joined`, `.person_removed`, `.delivery_failed`, `.reward_earned` (`userId`, `rewards`), `.reward_failed` |
| Word game (web) | `web.snake_started`, `web.snake_word_played`, `web.snake_word_saved`, `web.feed_started`, `web.feed_word_played` (`entryId` or `starterId`, `result`, `misses`), `web.explain_started`, `word_explain.completed`, `word_explain.failed`, `word_explain.grade_failed`, `meme_talk.completed` (`meme`, `status`, `level`, `fixes`), `meme_talk.failed` |
| Sign-in confirmed in the bot | `web.login_answered` |
| Admin's test accounts | `web.test_account_created`, `admin.test_account_created`, `web.test_link_opened`, `test_account.link_failed` (`testUserId`) |
| Cards | `cards.session_started`, `.card_rated`, `.session_finished`, `.rating_persist_failed` |
| Notifications | `notification.sent`, `.delivery_log_failed`, `.interaction` (`deliveryId`, `kind`, `action`), `.interaction_log_failed`, `.dictionary_exhausted`, `.preset.picked`/`.exhausted`/`.no_candidates`/`.unresolvable`, `nudge.*`, `retention.*` |
| Momentum | `momentum.effort_recorded` (debug), `.record_failed`, `.mature_word`, `.band_changed`, `.praise_shown`, `.recovery_shown`, `.progress_opened`, `.weekly_line_shown`, `.backfill_finished`, `.recompute_failed` |
| Promo codes | `promo.activation` (`status`, `surface`: `web` \| `bot`), `.extended` (`code`), `.ending_announced` (`code`, `where`: `telegram` \| `nowhere`), `.ending_failed`, `.sweep_failed` |
| Voice | `voice.transcribed`, `.transcribe_failed`, `.transcribe_empty`, `.too_long` |
| Words from a photo | `photo_words.completed`, `photo_words.failed` |
| Photo translation | `photo_translate.completed` (`sourceLang`, `corrected` — the learner named the language, `blocks`, `placed`, `ms`), `photo_translate.failed` |
| Folded details (web) | `card.details_loaded` (`part`, `ms` — what the learner waited after the tap), `card.details_failed` |
| TTS | `card.tts_played`, `.tts_failed` |
| Errors | `bot.error`, `bot.error_handler_failed` |

## Product events

A separate Postgres stream (`product_events`, shown on the admin Sales funnel page) for
aggregate product questions: `trackProductEvent(ctx, event, context)`.

- Closed vocabulary: `PRODUCT_EVENTS` in `packages/core/src/ports/product-event.repository.ts`.
- Two columns only — `event` and a short bounded `context`. No jsonb payload.
- Fire-and-forget: never awaited, never fails a flow. Pruned at 30 days, except `feature.run`
  (90, like AI calls) and `practice.*` (kept).
- Commands (`onCommand`) and `feature.used`/`feature.locked` (`paid-feature.helper.ts`) are
  already counted in one place each — don't add call sites for them. The website and the extension
  count `feature.used` through `countFeatureUse` (`learn-shared.ts`).

## Features: uses and AI spending

The admin Feature use page answers what each feature is worth: who uses it, how often, and what its AI
calls cost. Both sides are joined by a `ProductFeature` name
(`packages/core/src/modules/product-features/features.ts`).

- **Uses** — a `feature.run` product event, `context` = `<channel>.<feature>`, no prefix on the website
  (`featureContext`). Games and modes are counted by their `practice.started` instead.
- **AI calls** — a row in `ai_request_latencies` with `feature`, `channel` and `plan`. No call site names
  them: the AI adapter reads them from the trace when the call ends. An AI call outside a trace with a
  feature lands under "Not attributed". Every app that calls AI wires `setAIRequestMetricSink`.
- Both are kept for 90 days. The provider names no price for spoken words; the page says so.

The admin's **Who spends what** page (`/request-stats`) turns the same rows to people: who cost how much, and on what.
A person opened there shows their limits as they stand now, read by `readLimitUse`
(`packages/core/src/modules/limit-use`). It takes numbers and windows from the functions the product refuses by; a new
limit gets its line there, never a second count of its own.

A new feature is not done until it is counted:

1. Add it to `PRODUCT_FEATURES`, name it in `apps/admin/src/lib/feature-table.ts`, and describe it in
   `apps/admin-api/src/feature-catalog/catalog.ts`: what it is, and its Russian words for the panel's search.
2. Website and extension: give each route its line in `apps/web-api/src/route-features.ts` — `action`
   (each success is a use), `visit` (one per half an hour), `within` (AI calls only) or `null`. A test
   fails on a route without one.
3. Bot: `trackFeature(ctx, feature)` when the result is ready, and `enrichTrace({ feature })` before
   the first AI call.

## Games and learning modes: one journal

Every game and mode reports through the same two calls, so nothing has to be added per mode in the
database or the admin panel (Games and modes page). A new mode is not done until it makes them.

- **Funnel** — `practice.opened` / `.started` / `.finished` / `.saved`, `context` = a `PracticeMode`
  (`packages/core/src/modules/practice/modes.ts`), `bot.<mode>` in the bot. Web: `practiceStep(mode, step)`;
  the bot: `trackPractice(ctx, mode, step)`. `opened` is counted by the shell; add the mode to `PRACTICE_MODES`.
- **Answers** — one `word_review_log` row per answered word: `rating` (`again` = mistake), `misses`,
  `given` (what was answered instead), `lang`, and `entry_id` or `starter_id`. Web games: `practiceAnswer`;
  cards on both channels go through `rateEntry`.
- **Mistakes in writing and speech** — `learning_mistakes`, as before.
- On the web both go through `lib/outbox.ts`: kept on the device until the server has them, sent again
  after a failure, on `online`, on the next visit and before signing out. `answer_id` makes a repeat harmless.
- Neither is pruned. Kids mode sends steps only, stored with no user; its words stay on the device.
