# Architecture Rules

## Layers

- `packages/core` — platform-independent domain logic. Never imports adapters or apps;
  dependencies are injected.
- `packages/adapters/*` — integrations with external systems. No product-workflow logic.
- `packages/infra` — config (`loadConfig()` + Zod), the shared pino logger, scripts. Leaf
  dependency, no business logic.
- `apps/*` — wiring, UI, commands, HTTP routes. Composes core services; no business logic.

`pnpm lint:deps` enforces direction and forbids cycles. Never weaken a dependency-cruiser
rule to pass — extract shared types, inject, or break the cycle.

**Domain values live in the database.** Languages, modes and persisted enums come from the
DB cache or a constant exported by `packages/adapters/db` (`MAX_LEARNING_LANGS`,
`DEFAULT_DICTIONARY_NAME`, `AUDIENCE_GROUPS`, …) — never a hardcoded list or TS union.

## Ports and Adapters

- A port is an interface in `packages/core/src/ports/`, named for what core needs
  (`PaymentRepository`, `HostedPaymentProvider`), never for a vendor.
- An adapter implements one port for one external system. It translates — HTTP, SQL,
  vendor status codes — and decides nothing: no prices, no grants, no retries policy.
- Apps wire adapters into core services in their composition root (`container.ts`,
  `*.wiring.ts`). The bot and the web call the same core service; only the adapter set
  differs per channel.
- Test core through in-memory fakes of its ports; test an adapter against the vendor's
  documented responses at the HTTP boundary.

## Module Contracts

Behavioral invariants, not API surface — read source for signatures.

### AI adapter — `packages/adapters/ai`

- The only module that talks to the AI provider. No domain logic.
- Model and `maxRetries` are inputs, never hardcoded.
- Log every request: model, tokens, `cost_usd`, `duration_ms`.

### DB adapter — `packages/adapters/db`

- The only module that knows Drizzle/Postgres; everyone else goes through repositories.
- CRUD only, Drizzle only (no raw SQL), single `getDb()`, one repository per file.
- A new append-only log table joins `runTelemetryRetention` in the same change.
  `product_events` has its own horizon; `user_momentum` is never pruned.

### Notifications — `packages/adapters/notifications`

- Gets `sendFn` injected; never imports the bot. Log-and-continue on send errors; respect
  the user's timezone.
- **A tick asks memory before the database.** `NotificationSchedule` holds everyone's times in
  the bot process, so Neon sleeps through ticks with nobody due. Every write that can move a
  time goes through a container repository wrapped in `withScheduleSignal`; the web's writes
  reach the bot as a `BotSignal` over HTTP. The copy is reread daily at 00:00 UTC, so a direct
  SQL edit shows up by the next day. Other sweeps run in `whileDatabaseAwake`.
- **A scheduled notification is a subscription, not a nudge.** It always fires while
  enabled; never suppress it because the user is already active. `INACTIVITY_DAYS = 14` is
  a reachability ceiling, not targeting. Re-engaging users who never subscribed is a
  separate, unbuilt job. (Known tension: `processInactiveUsers` auto-pauses an opt-in
  after 14 days, sending `notifPaused` first.)
- **A learner on the Ascent gets one call to study a day in place of a word** (`sendStudyCall`, bot
  `notifications/study-call.ts`): what is left of the day and a link to the plan. No call to make, or a
  failed one, and the word goes out as usual, so the slot is never silent.
- **The `/settings` toggle is the only enable path.** Anything setting
  `notification_enabled = true` must also seed the admin default into an empty
  `notification_times` — an enabled user with an empty schedule never receives anything.
  `userRepository.updateNotificationPrefs` has no production callers and must not become a
  second enable path (knip won't warn: `exports` is off).
- **Word selection is layered and never repeats:** dictionary → editor's word pack → curated
  preset (when the dictionary is empty or exhausted) → empty-dictionary prompt. A lapsed
  user's card puts the pack first (Task 87). A picker with nothing new returns `null`; the
  pack layer never recycles a word. Pack and preset words come from the reviewed demo-card
  cache, else translated just-in-time.
- **A dictionary word is a card** (Task 86): the review-deck picker (due first, one card per
  entry, `notification_batch_size` of them) goes ahead of those layers for every type but
  `contextual`, and every card's word is recorded in the history. Reveal builds the deck on
  the tap and hands the message to the Cards (`fc:*`) handlers — never a second rating flow,
  never a second template. Only a word with no entry stays a prompt that Reveal translates.

### Accounts and sign-in — `packages/core/src/modules/identity`, `packages/adapters/auth`

- **One person, one `users` row, many ways in.** Each way in is an `identities` row
  `(channel, external_id)`. `createAccounts` is the only sign-in rule; the bot's auth
  middleware and every web login call it.
- **Methods join only by proof.** Telegram gives no email, so nothing is matched
  automatically. A signed-in person adds a method in web settings by passing its check
  (Telegram widget, Google ID token).
- **Telegram sign-in ends in the window it began in.** Safari, an installed app and Telegram's own
  browser each keep their own session, so a sign-in that finishes elsewhere leaves them on different
  accounts. The login page keeps a secret and opens `t.me/<bot>?start=signin_<sha256 of it>`
  (`login-link.ts`); the bot names the account and the page's code and asks; a yes writes a
  five-minute row to `web_login_approvals`; the page, asking `POST /api/auth/telegram/claim` while
  visible, trades the secret for a session once. The bot's answer never links to the site.
  An installed app sends `signapp_` instead and, on a phone, opens Telegram by `tg://`: a web address would
  leave it through a browser. No link opens an installed app on iOS, so the bot says to go back to the home screen.
  The question matters: anyone can send a link of their own, and a silent yes would hand them the account.
- **Telegram's phone-number window is the second way**, shown only in an ordinary browser: an installed
  app and Telegram's browser cannot finish it. Settings still links Telegram through it, because
  opening the bot would create a second account before the link, and accounts are never merged.
- **Two existing accounts are never merged.** Linking a method that already opens another
  account answers 409 `taken`; one account holds at most one id per method (`channel_taken`).
  The login page steers bot users to Telegram so they do not create a second account.
- **Passkeys** (`passkeys.ts`, adapter `packages/adapters/auth/src/passkey.ts`): Face ID, a fingerprint or the
  device's PIN, for people with neither Telegram nor Google. One `identities` row per account holds a random handle;
  `passkeys` holds one public key per device. A challenge lives in `passkey_challenges`, serves one answer and only
  the purpose it was made for. Signing in and signing up are two buttons: a browser does not tell "no passkey here"
  from "closed the window". A passkey made on a phone opens the account on a computer through the browser's QR code, and
  Settings then adds the computer's own. Passkeys are tied to the host of `WEB_APP_ORIGIN` for good: moving the site to another
  host locks out everyone who has no other way in. **Off since 2026-12-25** (owner: they work badly),
  until somebody switches them on in the admin panel, All Features.
- **An admin's test accounts** (`test-accounts.ts`, Settings on the site) are ordinary empty learners listed
  in `test_accounts`. They keep the limits of their plan but also have what is open to testers (`triesOut` in
  `resolveEntitlements`), so that what is being tried out can be walked through as a newcomer. Switching re-signs the session with an `owner` claim, the only way back. They go by hand
  or with the nightly sweep (`retention.wiring.ts`) once a day old, except one that holds a payment.
  The admin panel (Users) makes them too, each with a one-time link for any device: `<WEB_APP_ORIGIN>/test/#<token>`,
  one live link per account, an hour long. A plan chosen there (`startOnPlan`) comes with a period of its own, or
  the trial week given in onboarding would replace it. The panel has no bot token: the bot writes the link to the owner on the
  `test-account-link` signal. Pressing "Sign in" on the page uses the link up, not opening it, because messengers open
  links for a preview. The way back appears only in a browser where an admin was signed in.
- `users.telegram_id` is null for an account made with Google or a passkey until Telegram is linked; linking
  fills it. Anything that sends a Telegram message must skip rows without it.
- A legacy Telegram row (before `identities`, migration 0044) is found by `telegram_id`
  and its identity row self-heals; the common sign-in path does no write.
- Google: `sub` is the account id, never the email. The verifier checks signature
  (Google JWKS), issuer, expiry and our client id (`GOOGLE_CLIENT_ID`).
- **Google sign-in is a full-page visit, never a popup** (`google-sign-in.ts`): the page goes to Google and comes
  back to `/login/` with an ID token after `#`. A popup must message the page that opened it and stays white when
  it cannot (an installed app, a page reloaded by a new build). `<WEB_APP_ORIGIN>/login/` must be an "Authorized
  redirect URI" of the OAuth client in Google Cloud, or Google answers `redirect_uri_mismatch`.

### Paid features — `packages/core/src/modules/entitlements`

- `resolveFeatureStates` is the only rule: plan configuration, personal openings and role in, one state per feature
  out. The bot asks it on every tap, the web sends its answers as `access` in `/api/me`.
- **A feature is hidden by its switch in the admin panel (All Features), never by a constant in code.** The setting
  `feature_switches` closes it for everybody inside `getFeatureGroups` (`withSwitches`). To put a new feature behind it, add
  its id to `GROUPED_FEATURE_IDS`, its row to `FEATURE_CATALOG` and its routes to `ROUTE_FEATURES`; tests name what is missing.
  Code that writes `feature_groups` reads the stored row, not `getFeatureGroups`, or it would save the closed ones.
- `paid-features.ts` holds the ids a plan sells. The browser reads it through `@polyglot/core/paid-features`, and
  `paid-features-browser-safe` keeps it free of imports. The web's buttons are in `web-design.md`, "Paid features".
- **An open page follows a plan that changed elsewhere** (the bot, another tab, a late bank, an admin, the end of a
  period). Every web answer to a signed-in learner carries `LEARNER_PLAN_HEADER`; `me-store` asks `/api/me` again when it
  differs from the plan it holds, and the plan page reloads when `me.plan` changes. Never keep a second copy of the plan.
- Every daily limit is counted in the learner's calendar day (`learnerDay`, their timezone from the settings) and comes
  back whole at their midnight. Never count a sliding 24 hours: there is no moment to tell the learner. Someone who
  begins on the website gets the device's timezone; the others are on UTC until they choose one.

### Payments — `packages/core/src/modules/subscriptions`, `packages/adapters/payments`

- **One ledger for every channel.** Bot and web write the same `subscriptions` and
  `payments` tables. A user is one `users` row whatever they log in with (the web logs in
  through Telegram), so a plan bought anywhere is the same entitlement everywhere.
- **Per-channel providers, shared rules.** Telegram ToS: digital goods inside the bot are
  sold for Stars only, and the bot must never link out to the web checkout. The web sells
  by card through Comgate (Czech PSP: no reverse-charge VAT on its fees, so a Czech
  non-VAT-payer stays outside the "identifikovaná osoba" regime). Both reach core through
  ports; neither app decides prices, upgrades or grants.
- `decidePurchase` / `purchasableLadder` are the only upgrade rules; `grantPaidPeriod` is the
  only way a paid month opens.
- **Only a re-fetched charge grants.** A provider notification is a hint (Comgate pushes
  are unsigned): `settle` re-reads the charge, compares the amount to the pending row, and
  claims `pending → paid` once. A grant that throws releases the claim.
- **A discount is one month long.** `welcomeOffer` (half of Pro's first month until the day onboarding was finished is
  over) is the only judge of who gets it, on the last welcome screen, on `/plan` and in the checkout alike; the client
  only says that it showed the price (`offer: true`) and gets `offer_ended` when that is no longer so. The full price
  goes into `payments.renewal_amount_minor`, so no renewal can repeat the discount.
- **A trial bought out keeps its days**: `grantPaidPeriod` starts the month of the same plan where the trial ends.
- **Renewals repeat the price last paid**, or `renewal_amount_minor` where that is set, and run in the bot's renewal sweep for every
  channel, routed by `subscriptions.provider` (`routeRenewalsByProvider`). The mock renews
  only `provider = "mock"` rows. A network error rethrows — an outage never expires a payer.
- **The customer owns the renewal.** `subscriptions.renewal_canceled_at` set = the sweep never asks the provider;
  the paid period runs to its end, then Free. Switched on `/plan` through `setRenewal`.
- Comgate is off until `COMGATE_MERCHANT` and `COMGATE_SECRET` are set; recurring charges
  stay off until `COMGATE_RECURRING=on`, after Comgate support enables them for the shop.

### Report mail — `packages/core/src/modules/issue-reports`, `packages/adapters/mail`

- `withReportMail` wraps the report repository in both apps: a report from the bot or the web is saved, then mailed
  to `support@polyglot.monster`, which WEDOS forwards to the owner's inbox. The row is the report; a failed
  mail only logs `report_mail.failed`.
- `createDirectMail` hands the mail straight to the domain's MX on port 25: no account, no key. WEDOS keeps the sender
  address when it forwards, so Gmail checks the forwarder against our SPF. The TXT record on `polyglot.monster` must be
  `v=spf1 ip4:176.102.64.115 ip4:46.28.105.4 ip6:2a02:2b88:1:4::18 ~all`: our server, then `redir.wedos.net`.
- On in production (`REPORT_MAIL=on`, set by `deploy.yml`), off everywhere else.

### Core — `packages/core`

- No AI-provider concerns in core; model selection and retry are explicit inputs.
- **Translation template** (`src/shared`): `DEFAULT_TEMPLATE` is the single source of field
  visibility; presets are immutable; derive `TranslationOutputConfig` only via
  `resolveOutputConfig`.
- **i18n**: text only through `t(key, lang)`; a missing key falls back to `en`, never throws.
- **Validation**: pure functions, one `validate*` per rule returning a failure reason.
- **Translation**: single entry `translate()`; does not persist, knows nothing about the
  user, always validates before returning; language names via `getLangName()`.
- **Topics**: cache-first, batch translation calls.
- **Folded details of the web's translate card**: a request with `lazyDetails` gets the translations, synonyms and
  meaning only; `output.deferredDetails` names what is missing (a language, or `source`). Each row is one small AI call
  when it is opened (`POST /api/translate/details`, asked with the signed card), never counted as a translation.
  Save completes the rest behind the answer (`completeSavedCard`), since reviews and the bot read a saved word's
  examples. The bot still gets whole cards: Telegram's expandable quote says nothing when it is opened.
  Back to whole cards: stop sending `lazyDetails` (`apps/web/src/client/api.ts`, `use-word-explore.ts`).

### Screens apart from components — `apps/web/src`

The library that draws the site can be swapped without touching what the site does (owner, 2026-12-26: Vue now, React later).
Six folders, each knowing only what stands above it; `pnpm lint:deps` breaks the build on an import against the arrows:

| Folder | Holds | Knows |
| --- | --- | --- |
| `lib/` | plain functions and types | core |
| `client/` | what a screen knows and does; the ports it asks for | `lib/` |
| `platform/` | how a browser does it: requests, storage, vibration, the live stream | `client/`, `lib/` |
| `dom/` | the page a component stands in: history, scrolling, the tab's icon | `lib/` |
| `vue/` | how Vue follows it: refs over the stores, gestures, focus, icons | all of them |
| `components/` | what is drawn and which press calls what | `vue/`, `client/`, `dom/`, `lib/` |

- **To swap the library, replace `vue/` and `components/`.** The others name no library. A phone app also replaces
  `platform/` and `dom/`. `client/tsconfig.json` has no DOM, covers `client/` and `lib/` and runs in the build, so nothing
  of a browser slips into them either.
- **There are no exceptions to the arrows, and none are added:** a new screen starts in `client/`.
- **A screen asks for interfaces, never for who does the work.** `client/ports.ts` names what screens need; a screen takes
  only its own part of them (`ReviewPorts`). `createClient(ports)` in `container.ts` is the one place that puts everything
  together: what the app has one of (the learner, the settings, the language, the outbox, toasts) is made once and handed to
  the screens that need it. No library and no decorators: a port is a plain object, so a missing one is a type error, not a
  surprise at run time. The site's ports are `platform/web-ports.ts`.
- One screen is one `create<Screen>(ports, options)` that returns a `Store` (`client/store.ts`) and its actions: `review.ts`
  is the pattern. A component gets it by `useScreen(createReview, options)` (`vue/use-screen.ts`), which hands the screen
  everything it asks for and stops it with the component. The address is read by the component and comes in as
  `options`. A test hands the screen its own ports.
- **State is replaced, never changed in place.** Vue's deep `ref` hid the difference (`steps[step] = true`); a store does not.
- **Vue follows whatever store is read while it draws** (`vue/use-store.ts`, through `watchStores`), so a template may call
  any function of a screen. React would subscribe by hand: `useSyncExternalStore(store.subscribe, store.get)`.
- What the whole site reads (`me`, `settings`, `t`) comes from `vue/` as refs over the client's stores: no logic there.
- Which of its pictures a screen shows is decided there too (`reviewScreen`), and texts leave it as keys.
- **A moving picture is a port too** (`client/game-ports.ts`): the component hands over a `Surface`, a canvas on the site, the
  screen passes it to whoever draws there (`gameStages`), and hears of the game only through callbacks. The sound is opened by
  the screen inside the tap, before its first wait.
- Scrolling, focus, keys and open popovers' places stay in the component: each renderer has its own.
- **Pin a screen before moving it.** `apps/web/test/screens` opens a whole page, presses what is on it by name, answers for
  the server and keeps what was shown and asked as a snapshot. A scenario knows nothing of Vue but one `mount`, so it checks
  the same page drawn by another library too. Record it on the commit before the move (a `git worktree`), then run the same
  file on the new code: a snapshot recorded from the new code proves nothing. Break the new code on purpose a few times: a
  slip the scenarios miss needs one more scenario.

### Grammar track — `packages/core/src/modules/grammar-track`, `packages/core/src/modules/exercises`

- `exercises` knows the kinds of a question and grades an answer; it knows nothing about topics, so later lessons reuse
  it. `grammar-track` holds the topic format, when a topic comes back, who may see it, and `validate.ts`: every defect
  that the code can name.
- **Lessons are files first, rows second.** `content/<lang>/topics/*.json` is written by hand with its texts beside it.
  `pnpm study lint`, then `blind` and `judge` (two solvers who never see the answers), then `migration` fills an empty
  custom migration and writes `content/published.lock.json`. `pnpm test` checks the files against the lock. No step calls
  a paid model. A published topic changes only through a new migration.
- **An unread topic is for testers and admins only.** The rule is `visibility.ts`, never the page.
- A question leaves the lessons at its third complaint, or when a wrong option is chosen more often than the right one
  after 20 answers. It is a mark on the row, so the admin can put it back ("Study content"). A topic is hidden there too,
  with no deploy.
- A complaint goes straight to `/api/report`, not through the web outbox: that route allows ten an hour, and a refused one
  would hold back every save behind it.

### Word games — `packages/core/src/modules/word-snake`

- The server deals (`startWordSnake`: the learner's own words, due first, fitting their level, then starter
  words up to a full game); the browser plays, since a finger cannot wait for a request; each own word played comes back
  as one review (`SNAKE_REVIEW_RATING`), or, for a word not due yet (`SnakeItem.due`) that was skipped or got a hint it did not ask for,
  only as a record (`practice`). No sentences: a phrase has at most three words, since `inputType` calls up to six
  a phrase. The first `WARM_UP_WORDS` boards are short single words with no diagonal step and no wrong tile.
- All word games share one memory of played words, on the account (`playedBefore` reads `word_review_log`): new words
  first, ready-made ones included, then played ones, the longest ago first. A due word is dealt whatever was played, except in "Explain it to the monster": a miss there is no
  grade, so the word stays due and would open every game; it rests until 100 other words were played.
  There up to two places of five also go to guests, at random: a ready-made word, and one described at least 25 words ago,
  so the learner can feel they explain it better now.
- Words missed in one word game can be dealt by another (`again`, `againStarters` in `SnakeRequest` and `FeedRequest`): `pickSnakeItems` puts them
  before everything else, whatever their schedule, and `due` stays as the schedule has it, so nothing is graded for being asked again. The
  browser carries them over (`client/missed-words.ts`); an item says by `elsewhere` whether the other game could deal it, and only such a word is offered there.
- `apps/web` imports the engine through the `@polyglot/core/word-snake` entry (`session.ts`) and nothing else at runtime
  from core: the main entry pulls in Node-only code. The `word-snake-engine-browser-safe` rule keeps what that entry
  reaches free of any other import.

- `packages/core/src/modules/word-feed` ("Feed the monster") works the same way: `startWordFeed` deals one studied
  language, or every one with `language: "all"`, with `pickSnakeItems` and its own `fits`, and lays two traps per word (in a mixed game the same word in another studied language
  first; never a synonym of the answer nor a sweet that reads like the order). The order is always in the native language,
  from another card of the entry or its `nativeMeaning`; a word with neither is not asked. `byEar` turns it round
  (`withMeanings`): the word is said and the sweets are native meanings of words of its language, never of a synonym or of
  anything that sounds the same (`soundKey`, coarse on purpose); the route deals it only when the learner's pronunciation is open. Grades are the same: either way it is one of three. A right pick of three, or none in time, grades only a due word (`FeedItem.due`); a wrong pick always does, once a game. A missed word is
  asked again after the dealt ones (`FeedItem.returned`), so six right in ten usually fill the monster; it still opens the next game.
  Opened from the day's plan to learn new words (`unlearnt`), it deals the ones never recalled yet before all others.
  Opened to repeat, both this game and the snake deal the words that day counts first (`learnt`: due, recalled before, of the language asked for).
  Words not due are drawn at random from the dictionary.
  Its browser entry is `@polyglot/core/word-feed` (`session.ts`).
- `packages/core/src/modules/word-explain` ("Explain it to the monster") has no browser engine: `explainWord` judges each
  description on the server with two AI calls side by side. The guesser never sees the word (a model that knows the answer
  "guesses" it from anything); the reviewer does, and returns the synonyms that also count, at most two better words, up to four words that help to describe this one, a
  dictionary definition and a verdict: a description that fits the word and is enough passes even when the guesser named another word. Grammar and
  punctuation are never shown: most descriptions are dictated, and the slip may be the recogniser's (owner, 2026-12-25). A description that says the word itself is refused before any AI call. The allowance is its own
  (`word_explain` setting, zero credits). The server grades a guessed word; a miss is no grade.

- "Run by the phrase" needs the server only to save a phrase: its 491 English phrases (`run-phrases.json`, prepared by a model, with their meaning in every
  site language) and the host's recordings (`public/run/audio`, made by `run:audio`) ship with the site. In `apps/web/src`, `lib/phrase-run/run.ts`
  holds the rules and is tested by playing whole runs, `client/run-game.ts` what a run is given and what it leaves behind, and `platform/phrase-run/engine.ts` draws it. The engine is imported when a run begins,
  because it brings three.js; the service worker leaves that file out of what every visitor saves. Phrases are not the learner's
  words, so a run grades nothing. Each phrase has one topic (`RUN_TOPICS`), and every topic has at least four phrases for each stretch of each
  level, so a run can be made of one topic alone; a new topic needs that many. A run reports only `started`, `finished` and `saved`.
  Its finds and its shop serve the words: a rocket ends before the words appear, a shield never takes a wrong word, coins are worth more for right
  words in a row, and the letters on the way spell a word of the first stretch, already met (a missed one first), so no gate is given away. A press up at an open gate is
  a dash to the chosen word: the time to choose is cut short only by the learner. Coins and the bag are kept on the device (`lib/phrase-run/shop.ts`, `client/run-store.ts`);
  a helper from the bag is spent when it takes a blow, not when the run begins. No mistake ends a run: it costs coins of the current phrase and the
  streak, so whoever knows least meets all twelve phrases too. Three lives are a switch, off by default; without it nothing about lives is shown or sold, and
  spare lives stay in the bag. A phrase missed is asked again in the next runs, up to half of each stretch, until it is right the first time in a run (`missed` in `client/run-store.ts`).
- "Word slope" needs the server only for that too: a skier trains English phrasal verbs or collocations. The 332 pairs, thirty or more of each kind at each level from A1 to C1, come in families that
  share a word: give, wake, grow with "up", and some words have one partner. Every such word needs three pairs of its level and kind that list it as wrong,
  or it cannot be held; a wrong word is never the right one for the same partner in another pair, at any level (`slope-pairs.json`, prepared by a model, with their meaning in every site language) with a recorded example (`public/slope/audio`,
  `pnpm --filter @polyglot/web slope:audio`). In `apps/web/src`, `lib/slope/ride.ts` holds the rules and is tested by
  riding whole slopes, `client/slope-game.ts` which pairs come and what is kept of them, and `platform/slope` draws it in a plain 2D canvas (`painter.ts`; `game.ts` joins it to the rules). When a pair comes back is kept on
  the device, on the schedule of kids mode (`lib/kids-memory.ts`), in the order the pairs were last met (`rememberRide`). It reports only `started`, `finished` and `saved`.
- `packages/core/src/modules/meme-talk` ("English in memes", an activity, for testers until it is opened in the admin panel): the learner
  looks at a real meme and describes it in English; `describeMeme` answers with a comment, fixes, a native speaker's version and words to
  save, never a mark (owner, 2026-12-26). `memes.ts` says in our own words what each picture shows and why it is funny, and the judge compares
  with that: no model looks at the picture. The pictures are `apps/web/public/memes/<id>.webp`, kept on our own server. **Only a picture
  whose licence allows it** (public domain, CC0, CC BY, CC BY-SA) may be added, with its author, licence and source, which `MemePicture`
  shows beside it: most famous templates are somebody's photo or film still and are not free (owner, 2026-12-26). The allowance is its own
  (`meme_talk` setting, zero credits). Who would rather not write taps "What does the meme mean?": the caption and the joke are shown in
  the interface language from `apps/web/src/memes/meme-meanings.<lang>.json`, prepared beforehand, so it costs nothing and works with the
  allowance used up; for English it is `joke` itself. A new meme needs its text in all ten files (a test asks for it). Which memes were seen is kept on the device (`client/meme-talk.ts`); those marked `famous` come first.
- What is still being tried out is not shown until the server says who may open it; whoever had it on the last visit sees it at once
  (`apps/web/src/client/tried-out.ts`), or its tile would push the page down on every visit.
- "Radio intercept" (for testers until it is opened in the admin panel) is a listening game: turn a knob until a voice comes through the noise,
  then put its sentence together. It says the phrases of the run and plays the run's recordings (`public/run/audio`), a clip fetched only when its
  wave comes, so listening costs nothing on any plan. In `apps/web/src`, `lib/radio/radio.ts` holds the rules (the dial, the tiles, the verdict),
  `lib/radio/sound-alikes.ts` the words an ear confuses, `client/radio-game.ts` the game and `platform/radio-sound.ts` the noise and the voice. Two tiles of every wave only sound like a word that was said; a word that
  sounds *the same* must never be one, and a test asks for two for every phrase the game may deal, so a new phrase may need a new group there.
  A single word is saved through `POST /api/games/radio/words`, only if it stands in that phrase, which is also its context.
- The phrases of the run (the radio says them too) and the slope, and the books of "Crack the code" live in `packages/core/src/modules/game-phrases`, because both sides
  read them: the browser plays them (`@polyglot/core/run-phrases`, `/slope-pairs` and their `.json`, `/lock-books`), the server saves one by its id (`saveGamePhrase`), so nobody
  saves free text through a game. After a game `savedGamePhrases` says which ones the dictionary already has.

- "Crack the code" needs the server only to save a word and to say a sentence or a word; it lives in `apps/web/src/lib/code-lock`. `puzzle.ts` makes a lock from a random
  answer: true clues are added until one answer is left, then the needless ones are taken out. Digits: `clues.ts` holds the meaning,
  `sayings.ts` and `numbers.ts` the sentences. Riddles: `stories.ts` holds the meaning of every sentence (`RULES`) and
  `packages/core/src/modules/game-phrases/datasets/lock-books/<lang>.json` the sentence itself **in the same order**, so a sentence is changed in all 11 books and in `RULES` together.
  `ending` is said when the riddle is solved: it must be true whatever the answer was, and it has no id, so nothing speaks it.
  A book is loaded only for the studied and the native language. A clue's translation is the same clue in the other book. The clues are not
  the learner's words, so nothing is graded; only `started`, `finished` and `saved` are reported. A dial shows a word as its sentence needs it
  ("mit dem Zug"); `dictionary` beside it holds what is saved ("der Zug"), after the pattern of the starter words. The ids a word or a
  sentence is saved or spoken by carry the language (`lockWordId`, `lockSentenceId`), since one game may mix several; the server takes only
  a language the learner studies. The sentences with digits are made up in the browser and are not spoken. A new language needs `LOCK_LANGS`,
  `sayings.ts`, `numbers.ts` and a book.

### Friends — `packages/core/src/modules/friends`

- `service.ts` decides who becomes a friend: a request by nickname needs the other person's yes; a personal link is that yes
  already. One row per pair (`friendships`), changed only through `FriendRepository.change`, which locks both people.
- A declined request stays "waiting" for its sender, and asking again does not reach the person who declined.
- One link per learner (`friend_invites`): it lives 14 days after they last took it, and removing a friend closes it,
  the links with a word too.
- `friend-card.ts` is what the friend's page (`/friends/profile/`) shows: shared dictionaries, and numbers only if their owner opened them.
- `GET /api/me` returns `friendRequests`, `newWords`, `newReactions` and `dictionaryInvites`, added up on the menu. Requests and invitations are shown only there; a sent word also reaches Telegram, see below.
- **An open page learns what friends did without the database.** `withFriendNews` wraps the repositories and reports every
  write the other person can see; web-api keeps a stamp per learner in memory and sends it down one open connection
  (`GET /api/friends/live`, Server-Sent Events) at once and at every change. The connection checks only the signed token
  (`NO_DATABASE_PATHS`). On a new stamp the page asks the real routes: `GET /api/friends/counts` for the menu, and its own.
  Never add a database read to `/live`: it would keep Neon awake. Only a page on the screen is connected; a refused
  connection or a failing refresh is tried a few times and then left until the learner returns, for the same reason. A
  declined request makes no news for its sender. One web-api process only; a second needs a shared store.
- **A word in Telegram, for a friend who is not on the site.** `friend-reminder.ts` (web-api) waits `TELL_AFTER_MS` after a
  sent word. If the receiver has a page on the screen, the word counts as told (`shared_words.told_at`); if not, the bot gets
  the `friend-word` signal and writes one message per friend, whose button opens the first new word
  (`/friends/words/?with=…&word=…`). `telling.ts` holds the rules: not at night by the learner's clock, not again within an
  hour while the last words are unopened. The switch for reminders turns it off too. The same sweep runs whenever the
  scheduler wakes the database, which catches a lost signal and brings what waited out the night.
- **A reaction never writes to Telegram** (owner, 2026-12-25): it only adds to the count on the menu and the friend's row,
  until the word's sender opens the history (`shared_words.reaction_new_at`).

### History of the Ascent — `packages/core/src/modules/learning-path/path-history.ts`

One month of the climb by the learner's own days, over all their languages. `path_journal` keeps only what nothing else does
(scenes, ticks made by hand, summaries); rows are added, never changed. Words come from the dictionary and `word_review_log`
by the rules of the day's plan (`listStudied`, beside `countForDay`), level tests from `placement_results`. A new kind of
task on the Path writes its result there too, or the history has a hole.

### Short routes — `packages/core/src/modules/learning-path/short-plan.ts`

7, 14 or 30 days over the same steps as the Ascent: two columns of `learning_paths` (`short_days`, `short_from`) and no tasks of
their own, so the bot and the web read one plan. The day is counted, never stored: the days since `short_from` with
a word of its language saved or answered (`listStudied`) or a scene in it (`path_journal`), as a day of the Ascent is of one language. Another
length half-way keeps `short_from`; once the route is over the reminder (`study-call.ts`) is silent.

Open to everyone as `shortRoute`, a feature apart from the Ascent's `path`. An API route both need carries `or: "shortRoute"` in
`route-features.ts`; what stays `within("path")` is the Ascent's alone (summaries, climbing together), as is `short: null`.
On the site `client/study-way.ts` answers `hasAscent`, `hasPlan`, `followsPath` and what the page is called: ask it, not `featureAccess("path")`.

### Climbing together — `packages/core/src/modules/climb-together`

Two friends see each other's place on the Ascent once both have said yes (`climb_companions`: one row for each answer).

- `companionState` is the only rule of who sees what; a place is read only for "together". A no looks like no answer yet.
- The end of the friendship deletes both answers in the same transaction (`friendRepository.change`), so becoming friends
  anew does not bring the climb back.
- A link is the learner's ordinary invite under the prefix `c.`. It counts as its owner's yes only if they did make such a
  link (`friend_invites.climb`): the address alone proves nothing. The guest's yes is the button, never the visit.
- Only a friend with the feature `path` can be asked; without it the link is an invitation to be friends.

### Words between friends — `packages/core/src/modules/shared-words`

- A sent word (`shared_words`) is a copy: later edits of the sender's entry do not rewrite the history. The browser names an
  entry or hands back a signed card (`save-token.ts`), never text of its own.
- `for-learner.ts` decides what each person sees and saves: only their own languages. Someone who does not learn the word's
  language saves the same meaning in one they do learn.
- `translate.ts` adds the receiver's missing languages after the send has answered. One small AI call per word, meaning and
  language, kept for everyone in `quick_translations`; no plan pays. If it failed, Save asks again.
- `link.ts`: a word for someone who is not a friend yet. The link (`word_links`) holds a copy of the word; taking it makes the
  two friends and puts the word into their history, once per person. It opens the same `/friends/?invite=` page: a token that
  starts with `w.` brings a word (`link-token.ts`, shipped to the browser as `@polyglot/core/word-link`).
- When a friendship ends the history stays stored but closed, and opens again if they become friends again.
- At most 100 words per sender in 24 hours. New ones reach an open page through the news below.

### Shared dictionaries — `packages/core/src/modules/shared-dictionaries`

- A shared dictionary is a group of the members' own dictionaries (`shared_dictionary_people`). Every member keeps each word
  as an entry of their own, in their languages, so reviews, search and the bot know nothing about sharing.
- After a word is put into any dictionary call `syncSharedDictionary`; after one is taken out call `wordLeftDictionary`. Both
  do nothing for a dictionary that is not shared. The web and the bot use the same two.
- A person's word is one entry however many of their dictionaries it is in: a dictionary only links to it. "Add words" on the
  site (`addEntries`) adds links, so nothing is copied and the word keeps its place and its review progress.
- A new one can be made from a friend's page in one step (`createSharedDictionary`): if the invitation fails, the dictionary goes too.
- The admin is the member who joined first: when they leave, the next one takes over. Only the admin invites (friends),
  removes people, and takes a word out for everybody. A member removes a word only for themselves.
- Nobody loses a word through another person: it leaves the shared dictionary and stays among their own words.
- Deleting one's own dictionary, on the site or in the bot, is leaving. The default dictionary cannot be shared.
- Limits: 10 people, 500 words, 10 shared dictionaries per person. Each word costs one full AI card per member; cards are
  asked for one by one. Opening the dictionary on the site catches up on words that failed to arrive.

- **Days in a row earn rewards.** `shared_dictionary_additions` keeps who first added a word and on which day
  of their own calendar, from the moment a friend is in the dictionary. `streak.ts` counts the days: one miss in any seven is
  forgiven. A word taken out the same day does not count, nor does a word that was in the dictionary before.
- `rewards.ts` hands rewards out right after a word is published (`syncSharedDictionary` returns them): `LEARNER_REWARDS` to the
  learner, over all their shared dictionaries; `TEAM_REWARDS` by the days of the team in that dictionary: up to four
  members it takes everybody, in a bigger team the best four (`teamDaysInRow`), so one who is away blocks nobody. A step
  stays open once reached; its reward goes to each member whose own days reach it, a newcomer included. It brings a cover
  over the words, and nowhere else (`shared_dictionaries.team_days`):
  another place every day, the same for all members, more places with every step (`apps/web/src/lib/team-cover.ts`). Before the first step
  a team of two or more sees one plain place that does not change. A tap on a monster tells
  who it is, with a button to the friend's profile or, on the learner's own, to My monster; a member who is not a friend
  gets no button, as a profile opens to friends alone. What is earned (`learner_rewards`) is never taken back, and
  nobody is reminded or warned about their days: they invite, they do not press.
- They stand on the Progress page, and on the friend's page for those who show their progress (`reward-list.ts`, shipped to
  the browser as `@polyglot/core/rewards`). They are not worn: dressed in them the monster was overloaded (owner, 2026-12-24).
- The site tells about a new one on the strip above any page (`newRewards` in `/api/me`), the bot right under the word
  that earned it. A team medal completed by somebody else's word is told on the site only.

### The learner's own monster — `packages/core/src/modules/learner-profile`

- `rules.ts` names every part a monster can have, reads a stored one and checks a nickname; the browser gets it as
  `@polyglot/core/learner-profile`, and `learner-profile-rules-browser-safe` keeps it free of imports. Part ids are stored
  with the learner, so an id is never renamed or reused. `PATCH /api/profile` saves, `GET /api/me` returns `profile`.
- `nickname-presets.ts` holds the ready names of every interface language. The first `GET /api/me`
  after onboarding gives the learner a random free one (`ensureLearnerProfile`).
- The drawings are in `apps/web/src/lib/monster-art.ts`: one function of parts and a face. `MonsterBody` draws the
  learner's own (`vue/own-monster.ts`) or the app's; the landing site never fills that store, so it shows the app's.

### Starter words — `packages/core/src/modules/starter-words`

- Ready-made words for a learner whose dictionary is too small for a game: one row per concept, all eleven languages in
  it, so `starterWords(level, learning, native)` serves any pair with no AI call and no database.
- A starter word is nobody's until saved: never graded, never added by itself. A client names it by id and the server
  takes the text from the set (`findStarterWord`, `saveStarterWord`), so nobody saves or speaks free text through a game.
- No two rows may share a text in any language, or be synonyms: a game shows another row's translation as the wrong
  answer. The test catches a shared text; a synonym only a reader can.

### Word of the day — `packages/core/src/modules/word-of-day`

- 60 prepared words per CEFR level, one row per concept with the word, its meaning and an example in all eleven
  languages. Neither showing nor saving one asks the AI or spends a limit (`saveWordOfDay` skips the usual enrichment).
  The lists in `levels/`, `meanings/` and `examples/` own the text; `admin:seed` writes it to `daily_words` on every deploy, corrections included.
  The app reads only the table.
- The day changes at the learner's own midnight. Several studied languages take turns, one a day.
- The level is the one the learner wants to reach (`user_learning_languages.proficiency_level` holds the goal, B1 when none is set;
  `goalLevelOf` reads it). The bot asks for it with the language; the web asks in onboarding and in Settings.
  A word they already saved, removed, got as a translation or asked to translate is skipped, whatever its article, case or accents.
- `shown_daily_words` keeps what was shown each day: the word stays all day, even once saved (a new goal level changes it at once),
  and comes back after 30 days at the earliest. No such word left at the goal level: the next level up fills in.
- A client names a word by id and a studied language; the server takes the text from the table, as with starter words.

### Channels and the day's videos — `packages/core/src/modules/video-vocabulary`

- `creator-catalog.ts` is the vetted list, pinned by YouTube channel id: a name search returns
  namesakes and re-uploads. A channel gets in when it is secular, not political, not vulgar, still
  uploads, speaks the language it stands under and has captions. The list is not all
  academic: `life` holds bloggers, craftsmen, cooks and people filming their ordinary work. `news` channels are never offered;
  they only feed the day's videos. A new channel is a line here and nothing else.
- `getVideoCreatorGroups` moves the order on every day, so other channels lead each group.
- `createFreshVideos` makes "Trending today" for a learning language on the first request of the
  (UTC) day and keeps it in `video_fresh_picks` for everyone; no timer. It ranks the week's uploads
  of that day's channels by views per hour, then a light model drops politics, tragedy and
  preaching. Without the model's answer nothing new is shown: the last kept day stays.
- `createCreatorAbouts` writes what each channel is about in the interface language, once per
  channel and language (`video_creator_abouts`). An empty line is kept too, or a channel with
  nothing to say would be asked about on every visit.
- Both share one run between simultaneous visitors and rest after a failure (`shared-run.ts`).
- Channels are read from their own page and feed (`packages/adapters/youtube/src/channel.ts`);
  YouTube starts refusing frequent search requests.

### Browser extension — `apps/extension`, `packages/core/src/modules/quick-lookup`

- Two steps. A lookup (`runQuickLookup`) is a word into one short translation, answered by the
  learner's dictionary, then the cache shared by all learners (`quick_translations`, no user in it,
  pruned after 90 days), and only then one small AI call. Save is the normal `runTranslation` with
  channel `extension`, so it counts as one normal translation.
- The card is made of sections (`lookup-sections.ts`): translation, meaning, about, etymology, synonyms,
  examples, usage. Each is `auto`, `tap` or `off`, in the learner's own order, stored in
  `user_lookup_sections` and edited on `/extension/`. A section other than the translation is one request
  (`runQuickDetail`), cached for all learners in `quick_details`. A new section comes last and off for
  people with a saved layout. A section behind a plan is listed in `SECTION_FEATURES`.
- "About" asks the encyclopedia port first (`packages/adapters/wikipedia`). With a sentence the AI says which
  article is meant and Wikipedia confirms it exists: never show a title or a link the AI only named.
- The sentence around the word goes with a lookup, a section and a save. The shared tables keep only its hash
  (`context_key`): never store the sentence there, other learners read those rows. A sentence is never
  taken from a field someone types in (`apps/extension/src/lib/context.ts`).
- AI answers, sections included, have their own daily allowance per plan: the `quick_lookup` row of `system_settings`,
  default in `quick-lookup-config.ts`. It never touches the normal translation limit.
- The extension can be opened for one person on top of any plan: the `extension` key of a grant or a promo code, with
  its own number a day in `limits`. `spentAllowance` takes the larger of the plan's number and the gift's; a gift
  without a number gets `EXTENSION_GRANT_DAILY`, never "no limit". Only routes of the extension pass `grants`.
- A lookup names the paid feature behind each section the plan lacks (`sections[].locked`), and `audio.access`. The card
  marks those quietly and asks for nothing; it never decides itself what is paid or names a plan.
- Routes under `/api/ext/` accept only the extension's bearer token and answer any origin; every
  other route accepts only the session cookie. Never let one open the other's routes: the open CORS
  is safe only because no cookie works there.
- Connecting: the extension keeps a secret and opens `/extension/` with its hash; the learner presses
  one button; the code passes through the page and is useless without the secret. One row of
  `extension_connections` per browser; deleting the row revokes the token.
- The token stays in the background script. The card on a page asks by message and never holds it.
- Save answers "Saved" at once. The word waits in `save-queue.ts` (extension storage, retried every
  minute for an hour) and a refusal shows on the toolbar icon: never say "Saved" without the queue.
- The history of looked-up words (`apps/extension/src/lib/history.ts`) holds page addresses, so it stays in the
  extension's storage: never send an address to the server, and record nothing from a private window.
- The speaker beside a word follows the plan's `pronunciation` feature. A lookup signs a token per word it
  showed; `/api/ext/speak` speaks only from such a token, never client text.
- Permissions stay at `activeTab, alarms, contextMenus, scripting, storage`: no build reads a page the
  learner did not point at. Build, try and publish: `apps/extension/README.md`.

### Bot — `apps/bot`

- No business logic, no direct DB access. All user-facing text through i18n. One scene per
  file.
- The active mode owns every user turn: typed text and transcribed voice both go through
  `dispatchByActiveMode`. A new input channel reuses it (a reply to a mentor answer is the
  one override).
- **A card front hands over nothing.** Fronts render only through `renderCardFront` — the
  word plus the user's `CardFrontFields`. Meaning, explanation and translation belong to the
  back. `DEFAULT_CARD_FRONT_FIELDS` applies when there is no `user_card_templates` row.
- Never read `ctx.user.settings` — use `getSettings(userId)`.

### Onboarding — `apps/bot/src/onboarding`

- **Stateless.** No grammY conversation, session field or in-memory step state; every screen
  is re-derived from `users.onboarding_step` + language tables. Held state reintroduces the
  wait-timeout, swallowed-message and replayed-session failures.
- Persist each choice the moment it is made. A learning language is written only together
  with its CEFR level.
- Callback data uses the `onb:` prefix as one handler group; anything an onboarded user can
  tap uses a different prefix.
- **The web walks languages → level → two short games → the end** (`use-welcome.ts`, `use-first-words.ts`) over the same
  saved steps; its "demo" is the games. `dealFirstWords` picks the words from the ready-made ones by level, the same for
  a learner after a reload, and never asks the AI. The games are the real engines and boards, but nothing goes to the
  review schedule: a word seen seconds ago says nothing about knowing it.
- `/api/onboarding/words` deals and saves for whoever is in onboarding, whichever games the admin panel left open.
- `onboarding_demo_words` and `onboarding_demo_translations` are read by nothing since 2026-12-26; drop both in a later
  release.
- Generating demo cards never publishes — only the explicit `setActive` review does;
  unreviewed rows are invisible to reads. The demo tap never calls an AI adapter; a cache
  miss falls back to the production translate flow.
