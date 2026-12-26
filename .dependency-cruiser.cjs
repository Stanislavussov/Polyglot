/**
 * dependency-cruiser configuration for Polyglot monorepo.
 *
 * Enforces the canonical dependency direction across packages and
 * internal core modules. See @docs/tasks/22-dependency-cruiser.md and
 * @docs/fable/T28-dep-cruiser-allowlist.md.
 *
 * Package-level rules are enumerated denylists. Core-internal module rules
 * use an allowlist model (T28/A14): every core module is restricted to a
 * declared set of allowed sibling modules, and a default rule constrains any
 * module without an explicit allow rule to importing only itself — so a new
 * module is restricted by default rather than silently unconstrained.
 *
 * The bot scenes→adapters boundary (no-bot-scenes-importing-adapters) is an
 * error: scene/helper code reaches services through ctx.services; only the
 * composition root (container.ts) and bootstrap/entry files import adapters.
 */

const uiLibraries = ["^vue$", "node_modules/(vue|@vue|reka-ui|lucide-vue-next)/", "^(reka-ui|lucide-vue-next)$"];

/** Written before the layers. The list only gets shorter: a file leaves it once its logic is in client/. */
const webNotMovedYet = [
  "components/AddWordsSheet.vue",
  "components/AppShell.vue",
  "components/ArticlesView.vue",
  "components/CodeLock.vue",
  "components/ConnectExtensionView.vue",
  "components/DictionaryInvitations.vue",
  "components/DictionaryPeopleSheet.vue",
  "components/DictionarySwitcher.vue",
  "components/DictionaryView.vue",
  "components/DoneSoFar.vue",
  "components/EntryDetail.vue",
  "components/EntryDetailDialog.vue",
  "components/ExplainView.vue",
  "components/ExpressionsView.vue",
  "components/ExtensionConnections.vue",
  "components/ExtensionHistory.vue",
  "components/FeedStage.vue",
  "components/FriendInviteCard.vue",
  "components/FriendView.vue",
  "components/FriendWordsView.vue",
  "components/FriendsView.vue",
  "components/GrammarCheck.vue",
  "components/InviteSheet.vue",
  "components/LessonView.vue",
  "components/LevelTest.vue",
  "components/LoginView.vue",
  "components/LookupSectionsEditor.vue",
  "components/MemesView.vue",
  "components/MistakePractice.vue",
  "components/MistakesView.vue",
  "components/MonsterEditor.vue",
  "components/PaidFeatureSheet.vue",
  "components/PathBar.vue",
  "components/PathScene.vue",
  "components/PhotoWords.vue",
  "components/PlanView.vue",
  "components/PromoView.vue",
  "components/QuickNav.vue",
  "components/RadioView.vue",
  "components/RecommendChannel.vue",
  "components/RenewalOffSheet.vue",
  "components/ReportSheet.vue",
  "components/RewardsCard.vue",
  "components/RulesView.vue",
  "components/SettingsView.vue",
  "components/ShareWordSheet.vue",
  "components/SharedDictionarySheet.vue",
  "components/SignInMethods.vue",
  "components/SpeakButton.vue",
  "components/StudyRun.vue",
  "components/TalkView.vue",
  "components/TemplateEditor.vue",
  "components/TestAccounts.vue",
  "components/TestLinkView.vue",
  "components/TitleTranslation.vue",
  "components/TranslateView.vue",
  "components/TranslationBlock.vue",
  "components/VideosView.vue",
  "components/VoiceSampleButton.vue",
  "components/WelcomeDemo.vue",
  "components/WelcomeView.vue",
  "components/WordAskView.vue",
  "components/WordLock.vue",
  "components/WordOfDay.vue",
  "components/WordPickerView.vue",
  "lib/background-saves.ts",
  "lib/bot-sign-in.ts",
  "lib/code-lock/books.ts",
  "lib/first-steps.ts",
  "lib/game-next.ts",
  "lib/game-voice.ts",
  "lib/install-app.ts",
  "lib/kids-music.ts",
  "lib/lesson-uploads.ts",
  "lib/level-offer.ts",
  "lib/load-part.ts",
  "lib/long-date.ts",
  "lib/mentor-refusal.ts",
  "lib/own-words.ts",
  "lib/passkey.ts",
  "lib/path-choice.ts",
  "lib/path-place.ts",
  "lib/path-stage.ts",
  "lib/path-topics.ts",
  "lib/photo-lookup.ts",
  "lib/promo.ts",
  "lib/push.ts",
  "lib/report-form.ts",
  "lib/rewards.ts",
  "lib/scene-time.ts",
  "lib/second-way.ts",
  "lib/send-failure.ts",
  "lib/share-word.ts",
  "lib/sign-out.ts",
  "lib/slope/game.ts",
  "lib/suggestion-likes.ts",
  "lib/test-accounts.ts",
  "lib/use-card-details.ts",
  "lib/use-card-save.ts",
  "lib/use-card-template.ts",
  "lib/use-explain-game.ts",
  "lib/use-feed-game.ts",
  "lib/use-game-phrases.ts",
  "lib/use-game-words.ts",
  "lib/use-kids-game.ts",
  "lib/use-lesson-recording.ts",
  "lib/use-level-test.ts",
  "lib/use-loader-text.ts",
  "lib/use-lock-game.ts",
  "lib/use-meme-talk.ts",
  "lib/use-mentor-chat.ts",
  "lib/use-path-scene.ts",
  "lib/use-path.ts",
  "lib/use-photo-translation.ts",
  "lib/use-saves.ts",
  "lib/use-snake-game.ts",
  "lib/use-study-run.ts",
  "lib/use-talk-call.ts",
  "lib/use-voice-input.ts",
  "lib/use-word-explore.ts",
  "lib/word-game-settings.ts",
  "platform/rules-api.ts",
].map((file) => `^apps/web/src/${file.replaceAll(".", "\\.")}$`);

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    // ───────────────────────────────────────────────
    // Package-level rules
    // ───────────────────────────────────────────────

    {
      name: "no-core-importing-polyglot",
      comment: "@polyglot/core must not import any @polyglot/* package",
      severity: "error",
      from: { path: "^packages/core/src" },
      to: {
        path: [
          "^packages/adapters/",
          "^packages/infra/",
          "^apps/",
        ],
      },
    },
    {
      name: "no-adapter-db-importing-infra",
      comment: "@polyglot/adapter-db must not import @polyglot/infra",
      severity: "error",
      from: { path: "^packages/adapters/db/src" },
      to: { path: "^packages/infra/" },
    },
    {
      name: "no-adapter-ai-importing-infra",
      comment: "@polyglot/adapter-ai must not import @polyglot/infra",
      severity: "error",
      from: { path: "^packages/adapters/ai/src" },
      to: { path: "^packages/infra/" },
    },
    {
      name: "no-adapter-notifications-importing-infra",
      comment: "@polyglot/adapter-notifications must not import @polyglot/infra",
      severity: "error",
      from: { path: "^packages/adapters/notifications/src" },
      to: { path: "^packages/infra/" },
    },
    {
      name: "adapters-payments-auth-mail-only-core",
      comment: "@polyglot/adapter-payments, adapter-auth and adapter-mail talk to one vendor each: they import @polyglot/core, nothing else of ours",
      severity: "error",
      from: { path: "^packages/adapters/(payments|auth|mail)/src" },
      to: { path: ["^packages/infra/", "^packages/adapters/(?!payments/|auth/|mail/)", "^apps/"] },
    },
    {
      name: "no-adapter-db-importing-ai-or-notifications",
      comment: "@polyglot/adapter-db must not import @polyglot/adapter-ai or @polyglot/adapter-notifications",
      severity: "error",
      from: { path: "^packages/adapters/db/src" },
      to: {
        path: [
          "^packages/adapters/ai/",
          "^packages/adapters/notifications/",
        ],
      },
    },
    {
      name: "no-infra-importing-adapters-ai-or-notifications",
      comment: "@polyglot/infra must not import @polyglot/adapter-ai or @polyglot/adapter-notifications",
      severity: "error",
      from: { path: "^packages/infra/src" },
      to: {
        path: [
          "^packages/adapters/ai/",
          "^packages/adapters/notifications/",
        ],
      },
    },
    {
      name: "no-adapter-ai-importing-db-or-notifications",
      comment: "@polyglot/adapter-ai must not import @polyglot/adapter-db or @polyglot/adapter-notifications",
      severity: "error",
      from: { path: "^packages/adapters/ai/src" },
      to: {
        path: [
          "^packages/adapters/db/",
          "^packages/adapters/notifications/",
        ],
      },
    },
    {
      name: "no-adapter-notifications-importing-ai-or-db",
      comment: "@polyglot/adapter-notifications must not import @polyglot/adapter-ai or @polyglot/adapter-db",
      severity: "error",
      from: { path: "^packages/adapters/notifications/src" },
      to: {
        path: [
          "^packages/adapters/ai/",
          "^packages/adapters/db/",
        ],
      },
    },
    {
      name: "no-bot-scenes-importing-adapters",
      comment:
        "Bot scenes/helpers must reach services via ctx.services, never directly from adapters. " +
        "Raised to error in T28 after the T22 DI refactor removed the direct scene→adapter imports; " +
        "only the composition root (container.ts) and bootstrap/entry files may import adapters.",
      severity: "error",
      from: { path: "^apps/bot/src/scenes/" },
      to: {
        path: [
          "^packages/adapters/db/",
          "^packages/adapters/ai/",
          "^packages/adapters/notifications/",
        ],
      },
    },

    // ───────────────────────────────────────────────
    // Circular dependency rule
    // ───────────────────────────────────────────────

    {
      name: "no-circular",
      comment: "No circular dependencies anywhere in the codebase",
      severity: "error",
      from: {},
      to: { circular: true },
    },

    // ───────────────────────────────────────────────
    // Core-internal module rules (allowlist model — T28/A14)
    //
    // Instead of each module enumerating its forbidden neighbours
    // (a denylist, which silently lets any *unlisted* module import
    // anything), every core module is constrained to a declared set of
    // allowed sibling modules. The mechanism is a `forbidden` rule whose
    // `to.pathNot` names the allowed set: any import from the module into
    // another core module that is NOT in that set is flagged.
    //
    // The default rule below applies to every module that has no explicit
    // allow rule and constrains it to importing only itself — so a brand
    // new module is RESTRICTED by default until its allowed siblings are
    // declared here. Modules that legitimately import siblings
    // (validation, translation, context-enrichment, notifications) are
    // carved out of the default via `from.pathNot` and given their own
    // rule. Type-only imports are not analysed by dependency-cruiser
    // (tsPreCompilationDeps defaults to false), so these rules constrain
    // runtime (value) dependencies, which is the boundary that matters.
    // ───────────────────────────────────────────────

    {
      name: "core-module-no-undeclared-sibling-import",
      comment:
        "Default core-module boundary: a module may import only itself among core modules. " +
        "Any new module is restricted by default; declare an explicit allow rule below to widen it.",
      severity: "error",
      from: {
        path: "^packages/core/src/modules/([^/]+)/",
        // Modules with an explicit allow rule below are exempt from the default.
        pathNot:
          "^packages/core/src/modules/(friends|shared-words|shared-dictionaries|validation|translation|context-enrichment|notifications|expressions|tts|grammar-check|entitlements|translate-flow|word-picker|video-vocabulary|article-vocabulary|vocabulary|momentum|word-packs|conversation|lesson|quick-lookup|word-snake|word-feed|word-of-day|starter-words|game-phrases|promo|photo-words|photo-translate|word-explain|meme-talk|product-features|placement|learning-path|learning-topics|mentor|grammar-track)/",
      },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/$1/",
      },
    },
    // The learner's site is five layers, and what draws it can be changed without touching the rest
    // (@docs/agents/architecture.md, "Screens apart from components"):
    //   client/ what a screen knows and does -> platform/ how a browser does it -> vue/ how Vue follows it -> components/
    //   lib/ plain functions anyone may use
    {
      name: "web-client-draws-nothing",
      comment: "client/ runs under any renderer and on any platform: only itself, lib/ and core. Its tsconfig.json keeps the DOM out.",
      severity: "error",
      from: { path: "^apps/web/src/client/", pathNot: "\\.test\\.ts$" },
      to: { pathNot: "^(apps/web/src/(client|lib)/|packages/core/|@polyglot/core)" },
    },
    {
      name: "web-lib-knows-no-layer",
      comment: "lib/ is plain functions: it reaches neither the server nor the library that draws.",
      severity: "error",
      from: { path: "^apps/web/src/lib/", pathNot: ["\\.test\\.ts$", ...webNotMovedYet] },
      to: { path: ["^apps/web/src/(client|platform|vue|components)/", ...uiLibraries] },
    },
    {
      name: "web-platform-draws-nothing",
      comment: "platform/ is the browser behind the ports of client/, whatever library draws the site.",
      severity: "error",
      from: { path: "^apps/web/src/platform/", pathNot: ["\\.test\\.ts$", ...webNotMovedYet] },
      to: { path: ["^apps/web/src/(vue|components)/", ...uiLibraries] },
    },
    {
      name: "web-components-ask-the-client",
      comment: "A component draws what client/ knows; it never goes to the server or the browser's storage around it.",
      severity: "error",
      from: { path: "^apps/web/src/components/", pathNot: webNotMovedYet },
      to: { path: "^apps/web/src/platform/" },
    },
    {
      name: "word-snake-engine-browser-safe",
      comment:
        "The web plays the game with the real rules through @polyglot/core/word-snake (session.ts), so everything that " +
        "entry reaches ships to the browser: it may import only its own engine files, never a package or a port.",
      severity: "error",
      from: { path: "^packages/core/src/modules/word-snake/(session|chain|board|items|warm-up)\\.ts$" },
      to: { pathNot: "^packages/core/src/modules/word-snake/(session|chain|board|items|warm-up)\\.ts$" },
    },
    {
      name: "word-feed-engine-browser-safe",
      comment: "Same as word-snake: @polyglot/core/word-feed (session.ts) ships to the browser, so it imports nothing.",
      severity: "error",
      from: { path: "^packages/core/src/modules/word-feed/session\\.ts$" },
      to: { path: "." },
    },
    {
      name: "game-phrases-browser-safe",
      comment: "@polyglot/core/run-phrases and /slope-pairs ship to the browser, so they import nothing.",
      severity: "error",
      from: { path: "^packages/core/src/modules/game-phrases/(run-phrases|slope-pairs)\\.ts$" },
      to: { path: "." },
    },
    {
      name: "paid-features-browser-safe",
      comment: "@polyglot/core/paid-features ships to the browser, so it imports nothing.",
      severity: "error",
      from: { path: "^packages/core/src/modules/entitlements/paid-features\\.ts$" },
      to: { path: "." },
    },
    {
      name: "meme-talk-set-browser-safe",
      comment: "@polyglot/core/memes and /meme-talk (types.ts) ship to the browser: beside types they import nothing.",
      severity: "error",
      from: { path: "^packages/core/src/modules/meme-talk/(types|memes)\\.ts$" },
      to: { pathNot: "^packages/core/src/modules/meme-talk/types\\.ts$" },
    },
    {
      name: "word-explain-types-browser-safe",
      comment: "@polyglot/core/word-explain (types.ts) ships to the browser: beside types it imports nothing.",
      severity: "error",
      from: { path: "^packages/core/src/modules/word-explain/types\\.ts$" },
      to: { pathNot: "^packages/core/src/modules/word-snake/items\\.ts$" },
    },
    {
      name: "core-product-features-allowlist",
      comment: "product-features may import only practice: every game and mode is a feature under the same name",
      severity: "error",
      from: { path: "^packages/core/src/modules/product-features/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(product-features|practice)/",
      },
    },
    {
      name: "learning-topics-rules-import-nothing",
      comment: "@polyglot/core/learning-topics ships to the browser, so it imports nothing.",
      severity: "error",
      from: { path: "^packages/core/src/modules/learning-topics/learning-topics\\.ts$" },
      to: { path: ".+" },
    },
    {
      name: "learning-path-current-skill-imports-nothing",
      comment: "@polyglot/core/current-skill ships to the browser, so it imports nothing.",
      severity: "error",
      from: { path: "^packages/core/src/modules/learning-path/current-skill\\.ts$" },
      to: { path: ".+" },
    },
    {
      name: "core-learning-topics-allowlist",
      comment: "learning-topics names a topic in the learner's language (i18n) and changes it on their calendar (momentum)",
      severity: "error",
      from: { path: "^packages/core/src/modules/learning-topics/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(learning-topics|i18n|momentum)/",
      },
    },
    {
      name: "core-mentor-allowlist",
      comment: "mentor may import only learning-topics among core modules: its examples come from what the learner wants",
      severity: "error",
      from: { path: "^packages/core/src/modules/mentor/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(mentor|learning-topics)/",
      },
    },
    {
      name: "core-word-feed-allowlist",
      comment:
        "word-feed deals words as word-snake does (its picker), those on the learner's topics first, and fills up from starter-words",
      severity: "error",
      from: { path: "^packages/core/src/modules/word-feed/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(word-feed|word-snake|starter-words|learning-topics|i18n)/",
      },
    },
    {
      name: "core-friends-allowlist",
      comment: "friends may import learner-profile (what counts as the same nickname) and srs (which words count as learned)",
      severity: "error",
      from: { path: "^packages/core/src/modules/friends/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(friends|learner-profile|srs)/",
      },
    },
    {
      name: "core-shared-words-allowlist",
      comment:
        "shared-words sends to friends, translates once for everyone (translate-flow's small call, quick-lookup's store " +
        "key) and saves through vocabulary",
      severity: "error",
      from: { path: "^packages/core/src/modules/shared-words/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(shared-words|friends|translate-flow|quick-lookup|vocabulary|i18n)/",
      },
    },
    {
      name: "core-shared-dictionaries-allowlist",
      comment:
        "shared-dictionaries invites friends, hands words out as shared-words does, keeps them through vocabulary, and counts days in a row on the learner's calendar (momentum)",
      severity: "error",
      from: { path: "^packages/core/src/modules/shared-dictionaries/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(shared-dictionaries|friends|shared-words|vocabulary|momentum)/",
      },
    },
    {
      name: "core-promo-allowlist",
      comment: "promo may import only entitlements and subscriptions (what a plan already gives, and which plan to name)",
      severity: "error",
      from: { path: "^packages/core/src/modules/promo/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(promo|entitlements|subscriptions)/",
      },
    },
    {
      name: "learner-profile-rules-browser-safe",
      comment: "The monster page uses the real rules through @polyglot/core/learner-profile (rules.ts): no imports.",
      severity: "error",
      from: { path: "^packages/core/src/modules/learner-profile/rules\\.ts$" },
      to: { path: ".+" },
    },
    {
      name: "reward-list-browser-safe",
      comment: "The rewards on the Progress page come from @polyglot/core/rewards (reward-list.ts): no imports.",
      severity: "error",
      from: { path: "^packages/core/src/modules/shared-dictionaries/reward-list\\.ts$" },
      to: { path: ".+" },
    },
    {
      name: "login-link-browser-safe",
      comment: "The login page builds the bot link through @polyglot/core/login-link, so it ships to the browser: no imports.",
      severity: "error",
      from: { path: "^packages/core/src/modules/identity/login-link\\.ts$" },
      to: { path: ".+" },
    },
    {
      name: "word-link-browser-safe",
      comment: "The login page reads a friend's link through @polyglot/core/word-link (link-token.ts): no imports.",
      severity: "error",
      from: { path: "^packages/core/src/modules/shared-words/link-token\\.ts$" },
      to: { path: ".+" },
    },
    {
      name: "core-word-snake-allowlist",
      comment:
        "word-snake may import only starter-words (what it deals while the dictionary is small) and learning-topics (whose words come first)",
      severity: "error",
      from: { path: "^packages/core/src/modules/word-snake/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(word-snake|starter-words|learning-topics)/",
      },
    },
    {
      name: "core-starter-words-allowlist",
      comment: "starter-words may import only vocabulary (a saved word becomes a full card) among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/starter-words/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(starter-words|vocabulary)/",
      },
    },
    {
      name: "core-game-phrases-allowlist",
      comment: "game-phrases may import only vocabulary (a saved phrase becomes a full card) among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/game-phrases/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(game-phrases|vocabulary)/",
      },
    },
    {
      name: "core-word-of-day-allowlist",
      comment:
        "word-of-day may import vocabulary (a saved word becomes a full card), momentum (the learner's local day) and " +
        "word-explain (when two spellings are one word)",
      severity: "error",
      from: { path: "^packages/core/src/modules/word-of-day/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(word-of-day|vocabulary|momentum|word-explain)/",
      },
    },
    {
      name: "core-word-packs-allowlist",
      comment: "word-packs may import only word-picker (CEFR levels, word normalization) among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/word-packs/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(word-packs|word-picker)/",
      },
    },
    {
      name: "core-momentum-allowlist",
      comment:
        "The goal ladder grants plan time, so it reads subscription provider names; its copy keys are typed against i18n; " +
        "a word's long-term-memory threshold is an SM-2 fact, so it is read from srs.",
      severity: "error",
      from: { path: "^packages/core/src/modules/momentum/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(momentum|subscriptions|i18n|srs)/",
      },
    },
    {
      name: "web-api-no-other-app",
      comment:
        "web-api is its own channel: it shares logic through packages/core, never by importing the bot or admin-api. " +
        "Only its integration tests may reach the bot's test harness, so bot and web run over one container.",
      severity: "error",
      from: { path: "^apps/web-api/src/", pathNot: "\\.integration\\.test\\.ts$|^apps/web-api/src/test-helpers/" },
      to: { path: "^apps/(bot|admin-api|admin|web)/" },
    },
    {
      name: "web-api-tests-only-bot-test-helpers",
      severity: "error",
      from: { path: "^apps/web-api/src/" },
      to: { path: "^apps/bot/src/", pathNot: "^apps/bot/src/test-helpers/" },
    },
    {
      name: "core-translate-flow-allowlist",
      comment:
        "translate-flow is the channel-neutral translation use case: it composes detection, quota, enrichment and the pipeline",
      severity: "error",
      from: { path: "^packages/core/src/modules/translate-flow/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot:
          "^packages/core/src/modules/(translate-flow|translation|context-enrichment|language-detect|entitlements|input-analysis|i18n|vocabulary)/",
      },
    },
    {
      name: "core-quick-lookup-allowlist",
      comment:
        "quick-lookup is the extension's one-word translation: it shares input rules with translate-flow, language hints with language-detect, and meters through entitlements",
      severity: "error",
      from: { path: "^packages/core/src/modules/quick-lookup/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot:
          "^packages/core/src/modules/(quick-lookup|translate-flow|language-detect|entitlements|input-analysis|i18n|rate-limit)/",
      },
    },
    {
      name: "core-photo-words-allowlist",
      comment: "photo-words picks words from a photo: it needs language names from i18n and meters through entitlements",
      severity: "error",
      from: { path: "^packages/core/src/modules/photo-words/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(photo-words|entitlements|i18n|rate-limit)/",
      },
    },
    {
      name: "core-photo-translate-allowlist",
      comment: "photo-translate writes a photo's text in the learner's language: it needs language names from i18n and meters through entitlements",
      severity: "error",
      from: { path: "^packages/core/src/modules/photo-translate/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(photo-translate|entitlements|i18n|rate-limit)/",
      },
    },
    {
      name: "core-meme-talk-allowlist",
      severity: "error",
      comment: "meme-talk needs language names for its prompt (i18n) and the daily allowance (entitlements).",
      from: { path: "^packages/core/src/modules/meme-talk/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(meme-talk|entitlements|i18n)/",
      },
    },
    {
      name: "core-word-explain-allowlist",
      comment:
        "word-explain deals words as the other word games do (word-snake's picker, starter-words), needs language names " +
        "from i18n and meters through entitlements",
      severity: "error",
      from: { path: "^packages/core/src/modules/word-explain/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot:
          "^packages/core/src/modules/(word-explain|word-snake|word-feed|starter-words|learning-topics|entitlements|i18n|rate-limit)/",
      },
    },
    {
      name: "core-learn-flows-allowlist",
      comment:
        "word-picker and video-vocabulary are channel-neutral use cases (bot + web): they meter through entitlements and save through vocabulary; a set may be on a topic of the learner's own (learning-topics)",
      severity: "error",
      from: { path: "^packages/core/src/modules/(word-picker|video-vocabulary)/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/($1|entitlements|vocabulary|learning-topics)/",
      },
    },
    {
      name: "core-article-vocabulary-allowlist",
      comment:
        "article-vocabulary is the video flow for web articles: it reuses video-vocabulary's prompt pieces and saves through vocabulary",
      severity: "error",
      from: { path: "^packages/core/src/modules/article-vocabulary/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(article-vocabulary|video-vocabulary|vocabulary)/",
      },
    },
    {
      name: "core-vocabulary-allowlist",
      comment: "vocabulary may import only context-enrichment among core modules (enriching a saved entry)",
      severity: "error",
      from: { path: "^packages/core/src/modules/vocabulary/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(vocabulary|context-enrichment)/",
      },
    },
    {
      name: "core-entitlements-allowlist",
      comment: "entitlements may import only rate-limit and subscriptions (quota decisions) and momentum (the learner's local day) among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/entitlements/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(entitlements|rate-limit|subscriptions|momentum)/",
      },
    },
    {
      name: "core-validation-allowlist",
      comment: "validation may import only i18n among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/validation/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(validation|i18n)/",
      },
    },
    {
      name: "core-conversation-allowlist",
      comment:
        "conversation may import i18n (language names), entitlements (role overrides for the minutes pool), srs (the mistake review schedule), mentor (its model chain and learner levels) and grammar-check (mistake category names)",
      severity: "error",
      from: { path: "^packages/core/src/modules/conversation/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(conversation|i18n|entitlements|srs|mentor|grammar-check)/",
      },
    },
    {
      name: "core-learning-path-allowlist",
      comment:
        "learning-path starts from the level test (placement) and counts a day on the learner's calendar (momentum); a scene names its languages (i18n) corrects by the shared rule of what is no mistake (grammar-check), and is about what the learner likes (learning-topics)",
      severity: "error",
      from: { path: "^packages/core/src/modules/learning-path/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(learning-path|placement|momentum|i18n|grammar-check|learning-topics)/",
      },
    },
    {
      name: "core-grammar-track-allowlist",
      comment:
        "grammar-track lives without the Path, so it never imports learning-path: it asks exercises, and credits a day of study (momentum)",
      severity: "error",
      from: { path: "^packages/core/src/modules/grammar-track/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(grammar-track|exercises|momentum)/",
      },
    },
    {
      name: "core-placement-allowlist",
      comment:
        "placement (the level test) tells its result in the learner's language and lets testers retake it at once: it may import i18n and entitlements (roles without limits)",
      severity: "error",
      from: { path: "^packages/core/src/modules/placement/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(placement|i18n|entitlements)/",
      },
    },
    {
      name: "core-lesson-allowlist",
      comment:
        "lesson (a recorded class with a human teacher) is heard, checked and reviewed the way a conversation is: it may import conversation, i18n (language names) and entitlements (roles without a lesson cap)",
      severity: "error",
      from: { path: "^packages/core/src/modules/lesson/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(lesson|conversation|i18n|entitlements)/",
      },
    },
    {
      name: "core-grammar-check-allowlist",
      comment: "grammar-check may import only i18n (language names, code normalization) among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/grammar-check/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(grammar-check|i18n)/",
      },
    },
    {
      name: "core-translation-allowlist",
      comment: "translation may import only i18n, input-analysis, and validation among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/translation/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(translation|i18n|input-analysis|validation)/",
      },
    },
    {
      name: "core-context-enrichment-allowlist",
      comment: "context-enrichment may import only translation among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/context-enrichment/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(context-enrichment|translation)/",
      },
    },
    {
      name: "core-notifications-allowlist",
      comment: "notifications may import only i18n among core modules",
      severity: "error",
      from: { path: "^packages/core/src/modules/notifications/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(notifications|i18n)/",
      },
    },
    {
      name: "core-expressions-allowlist",
      comment: "expressions may import only i18n (language names in the prompt) and learning-topics (what the phrase is about)",
      severity: "error",
      from: { path: "^packages/core/src/modules/expressions/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(expressions|i18n|learning-topics)/",
      },
    },
    {
      name: "core-tts-allowlist",
      comment:
        "tts may import only vocabulary among core modules — the pronunciation buttons " +
        "must follow the same language ordering as the card blocks above them, and that " +
        "ordering has exactly one definition (vocabulary/translation-order).",
      severity: "error",
      from: { path: "^packages/core/src/modules/tts/" },
      to: {
        path: "^packages/core/src/modules/",
        pathNot: "^packages/core/src/modules/(tts|vocabulary)/",
      },
    },
  ],
  options: {
    doNotFollow: {
      path: ["node_modules", "dist", "\\.test\\.ts$", "\\.spec\\.ts$"],
    },
    tsConfig: {
      fileName: "tsconfig.json",
    },
    moduleSystems: ["es6", "cjs"],
  },
};
