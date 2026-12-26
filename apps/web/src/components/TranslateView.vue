<template>
  <section class="flex flex-1 flex-col">
    <!-- The page needs no visible title: the greeting and the box say what it is for. -->
    <h1 class="sr-only">{{ t("web.translate.title") }}</h1>
    <!-- One frame for all three modes: the action row, the greeting and then the box, so the box stays exactly where it
         was when the mode changes. Only the row's button differs: history (phones), a new mentor topic, or none.
         The word of the day takes the row's free side. -->
    <div class="flex min-h-11 items-center justify-end gap-2">
      <WordOfDay v-show="mode === 'translate'" />
      <button
        v-if="mode === 'translate' && phone"
        type="button"
        class="btn-secondary min-h-11 w-11 shrink-0 px-0"
        :aria-label="t('web.translate.recent')"
        :title="t('web.translate.recent')"
        @click="historyOpen = true"
      >
        <History class="size-5" aria-hidden="true" />
      </button>
      <MentorNewTopic v-else-if="mode === 'mentor' && mentorChat" :chat="mentorChat.chat" />
    </div>
    <!-- Desktop greets above an empty box; the first answer folds it away smoothly instead of yanking the box up. -->
    <Transition name="collapse">
      <div v-if="!phone && modeEmpty" class="collapse-box">
        <div><TranslateGreeting inline :mode="mode" /></div>
      </div>
    </Transition>

    <!-- The mentor and check modes are their Learn pages' own components, so they work and look the same wherever opened.
         Kept mounted while translating, so switching back returns to the same conversation or result. -->
    <MentorChat v-show="mode === 'mentor'" id="translate-mentor-input" ref="mentorChat" v-model:question="text" class="mt-4" :toolbar="false" :access="featureAccess('mentor')" @locked="showPlansFor">
      <template #tools="{ busy: asking }">
        <ModeMenu :model-value="mode" :disabled="asking" @update:model-value="setMode" @chosen="focusInput()" />
      </template>
    </MentorChat>
    <GrammarCheck v-show="mode === 'grammar'" id="translate-grammar-input" ref="grammarCheck" v-model:text="text" class="mt-4">
      <template #tools="{ busy: checking }">
        <ModeMenu :model-value="mode" :disabled="checking" @update:model-value="setMode" @chosen="focusInput()" />
      </template>
    </GrammarCheck>
    <template v-if="mode === 'translate'">
    <!-- grid-cols-1, not an implicit column: that one grows to the longest unbreakable word and pushed the page past the screen. -->
    <div class="mt-4 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] xl:items-start">
      <ComposerCard
        id="translate-input"
        ref="composer"
        v-model="text"
        class="xl:col-start-1 xl:row-start-1"
        :placeholder="t('web.translate.placeholder')"
        :submit-label="t('web.translate.submit')"
        :max-length="MAX_LENGTH"
        :busy="busy || retranslating"
        :cancellable="busy"
        @submit="submit()"
        @cancel="cancelTranslation"
      >
        <template #tools="{ voiceBusy }">
          <ModeMenu :model-value="mode" :disabled="busy || voiceBusy" @update:model-value="setMode" @chosen="focusInput()" />
          <PhotoSheet :disabled="busy || voiceBusy" />
        </template>
        <template #notice>
          <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
          <div v-else-if="clarification" class="card space-y-4" role="alert">
            <p class="text-sm">{{ clarification.view.message }}</p>
            <div v-if="languageChoices.length > 0" class="flex flex-wrap gap-2">
              <button
                v-for="code in languageChoices"
                :key="code"
                type="button"
                class="btn-secondary"
                @click="answer(clarification.text, { sourceLang: code })"
              >
                <LangFlag :code="code" />{{ languageName(code) }}
              </button>
            </div>
            <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button
                v-for="option in answerOptions"
                :key="option.kind + option.value"
                type="button"
                :class="option.kind === 'typo_correction' ? 'btn-primary' : 'btn-secondary'"
                @click="pick(option)"
              >
                {{ option.kind === "translate_as_written" ? t("web.translate.asWritten") : option.label }}
              </button>
            </div>
          </div>
          <div v-else-if="languageQuestion" class="card space-y-4" role="alert">
            <p class="text-sm">
              {{ t(languageQuestion.kind === "ambiguous" ? "web.translate.whichLanguage" : "web.translate.unknownLanguage", { word: languageQuestion.text }) }}
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="code in languageQuestion.languages"
                :key="code"
                type="button"
                class="btn-secondary"
                @click="answer(languageQuestion.text, { sourceLang: code })"
              >
                <LangFlag :code="code" />{{ languageName(code) }}
              </button>
            </div>
          </div>
          <div v-else-if="otherLanguage" role="alert" class="space-y-2 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
            <p>
              <LangFlag :code="otherLanguage.lang" />
              {{ t(otherLanguage.supported ? "web.translate.addLanguage" : "web.translate.languageUnsupported", { lang: languageName(otherLanguage.lang) }) }}
            </p>
            <template v-if="!otherLanguage.supported && otherLanguage.languages.length > 0">
              <p>{{ t("web.translate.pickOwnLanguage") }}</p>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="code in otherLanguage.languages"
                  :key="code"
                  type="button"
                  class="btn-secondary"
                  @click="answer(otherLanguage.text, { sourceLang: code })"
                >
                  <LangFlag :code="code" />{{ languageName(code) }}
                </button>
              </div>
            </template>
            <button
              v-if="otherLanguage.supported"
              type="button"
              class="btn-primary"
              @click="answer(otherLanguage.text, { addLanguage: otherLanguage.lang })"
            >
              {{ t("web.translate.addAndTranslate", { lang: languageName(otherLanguage.lang) }) }}
            </button>
            <button
              v-if="otherLanguage.supported"
              type="button"
              class="btn-secondary"
              @click="translateOnce(otherLanguage.text, otherLanguage.lang)"
            >
              {{ t("web.translate.translateOnce") }}
            </button>
          </div>
          <!-- A card from history too old to save: one tap makes it again, fresh and saveable. -->
          <div v-else-if="staleSave" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
            <span>{{ t("web.translate.saveExpired") }}</span>
            <button type="button" class="btn-secondary" @click="translateAgain">{{ t("web.translate.translateAgain") }}</button>
          </div>
          <p v-else-if="errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {{ t(errorKey, errorParams) }}
          </p>
        </template>
        <!-- Touch keyboards have no Shift+Enter, so the hint only misleads there. -->
        <p class="mt-2 hidden truncate px-3 text-sm text-ink-muted md:block [@media(pointer:coarse)]:hidden">{{ t("web.translate.hint") }}</p>
      </ComposerCard>

      <!-- Silent while the card types itself out: every partial was read aloud again. -->
      <!-- Phones pad the page under a fixed 56px header: the card stops below it, not under it. -->
      <div ref="cardArea" class="min-w-0 scroll-mt-[4.5rem] md:scroll-mt-4 xl:col-start-1 xl:row-start-2" :aria-live="waiting ? 'off' : 'polite'">
        <TranslateCard
          v-if="card || busy"
          :card="card"
          :seq="resultSeq"
          :busy="busy"
          :stale="stale"
          :asked="asked"
          :wait-text="loaderText"
          :explore="explore"
          :details="details"
          :saving="saving"
          @pick-word="searchSynonym"
          @pick-sense="pickSense"
          @customize="openTemplate"
        />
        <TranslateGreeting v-else-if="phone" />
      </div>

      <TranslateHistory
        v-if="!phone"
        class="card xl:col-start-2 xl:row-span-2 xl:row-start-1"
        titled
        :items="history"
        :key-of="wordKey"
        @open="openHistory"
        @forget="forget"
        @clear="clearHistory"
      />
    </div>

    <CardTemplateSheet :open="templateOpen" :template="template" @close="templateOpen = false" @again="translateWithNewParts" />
    <BottomSheet :open="historyOpen" @close="historyOpen = false">
      <template #title>{{ t("web.translate.recent") }}</template>
      <TranslateHistory :items="history" :key-of="wordKey" @open="openFromSheet" @forget="forget" @clear="clearHistory" />
    </BottomSheet>
    </template>
    <!-- Last on the page and at the foot of a short one, so it is there to find without standing beside the answer. -->
    <p class="mt-auto text-balance pt-10 text-center text-sm text-ink-muted">{{ t("web.translate.aiNote") }}</p>
  </section>
</template>

<script setup lang="ts">
import LangFlag from "./LangFlag.vue";
import { History } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { usePhoneLayout } from "../lib/mobile-dock";
import { haptic } from "../lib/haptics";
import { useLoaderText } from "../lib/use-loader-text";
import { captureEarlyInput, earlyFocused, earlyText } from "../lib/early-input";
import { useMainInput } from "../lib/use-main-input";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { isOwnLanguage, languageName, settings } from "../lib/settings-store";
import { cardOnScreen, cardPieces, showsTranslation } from "../lib/card-reveal";
import type { Clarification, ClarificationOption, TranslateAnswer, TranslateResult } from "../lib/types";
import { withoutHiddenFields } from "../lib/card-template";
import { useCardTemplate } from "../lib/use-card-template";
import { useCardDetails } from "../lib/use-card-details";
import { useCardSave, wordKey } from "../lib/use-card-save";
import { useWordExplore } from "../lib/use-word-explore";
import CardTemplateSheet from "./CardTemplateSheet.vue";
import ComposerCard from "./ComposerCard.vue";
import LimitNotice from "./LimitNotice.vue";
import TranslateGreeting from "./TranslateGreeting.vue";
import { featureAccess, lockedFeature, showPlansFor } from "../lib/paid-features";
import TranslateCard from "./TranslateCard.vue";
import TranslateHistory from "./TranslateHistory.vue";
import BottomSheet from "./BottomSheet.vue";
import MentorChat from "./MentorChat.vue";
import GrammarCheck from "./GrammarCheck.vue";
import MentorNewTopic from "./MentorNewTopic.vue";
import ModeMenu from "./ModeMenu.vue";
import WordOfDay from "./WordOfDay.vue";
import PhotoSheet from "./PhotoSheet.vue";
import type { ComposerMode } from "../lib/composer-modes";
import { sharedText } from "../lib/pwa";

const MAX_LENGTH = 500;
const HISTORY_SIZE = 10;
const HISTORY_KEY = "polyglot.translate.history";

const composer = ref<InstanceType<typeof ComposerCard> | null>(null);
const mentorChat = ref<InstanceType<typeof MentorChat> | null>(null);
const grammarCheck = ref<InstanceType<typeof GrammarCheck> | null>(null);
// Every visit opens as a translator: the other modes are one tap away, and a remembered mode surprised learners.
const mode = ref<ComposerMode>("translate");

async function setMode(next: ComposerMode): Promise<void> {
  mode.value = next;
  await nextTick();
  focusInput();
}

const historyOpen = ref(false);
const modeEmpty = computed(() => {
  if (mode.value === "mentor") return mentorChat.value?.empty ?? true;
  if (mode.value === "grammar") return grammarCheck.value?.empty ?? true;
  return !card.value && !busy.value;
});
const phone = usePhoneLayout();
// Text typed into the loading page's early input carries over, caret and all.
captureEarlyInput();
const text = ref(earlyText.value);
const { focus: focusInput } = useMainInput(() => {
  const box = { translate: composer, mentor: mentorChat, grammar: grammarCheck }[mode.value];
  return box.value?.el ?? null;
});
const busy = ref(false);
let inFlight: AbortController | null = null;
// Past the server's own model timeout: a stalled connection otherwise left the loader spinning for good.
const CLIENT_TIMEOUT_MS = 90_000;
const loaderText = useLoaderText(busy);
const result = ref<TranslateResult | null>(null);
// The card as it settles during a request; `card` is what the page shows.
const preview = ref<TranslateResult | null>(null);
// Each new wait phrase ("looking in the dictionary…") is a step of the search: a light tick says it is still going.
// Once the translation shows, the streamed pieces tick instead.
watch(loaderText, (phrase) => {
  if (phrase && busy.value && !(preview.value && showsTranslation(preview.value))) haptic("tick");
});
const onScreen = computed(() => (busy.value ? cardOnScreen(result.value, preview.value) : { card: result.value, stale: false }));
const template = useCardTemplate();
const templateOpen = ref(false);
// `result` stays whole, so a part turned off and on again comes back without a new translation.
const card = computed(() => {
  const shown = onScreen.value.card;
  return shown && template.fields.value ? withoutHiddenFields(shown, template.fields.value) : shown;
});
// The previous word, held dimmed under the waiting monster until the new card has something to show.
const stale = computed(() => onScreen.value.stale);
// Bumped per shown result so each card opens folded, even when the same word is shown again.
const resultSeq = ref(0);
// The card being typed out is not checked yet: its actions wait for the final one. The key keeps the word's history
// and the mentor's answers while a row opened on the card brings its text.
const explore = useWordExplore(() => (card.value && !busy.value ? { kind: "card", card: card.value, key: `shown:${resultSeq.value}` } : null), { onReplace });
const details = useCardDetails({
  current: () => (busy.value ? null : result.value),
  cardKey: () => resultSeq.value,
  onLoaded: (loaded) => {
    result.value = loaded;
    updateHistory(loaded, () => loaded);
  },
  onExpired: () => {
    staleSave.value = true;
  },
});
const retranslating = explore.retranslating;
const waiting = computed(() => busy.value || retranslating.value);
const asked = ref("");
const errorKey = ref<string | null>(null);
const errorParams = ref<Record<string, string | number>>({});
const languageQuestion = ref<{ text: string; kind: "ambiguous" | "unrecognized"; languages: string[] } | null>(null);
const otherLanguage = ref<{ lang: string; supported: boolean; text: string; languages: string[] } | null>(null);
const staleSave = ref(false);
const clarification = ref<{ text: string; view: Clarification } | null>(null);
const languageChoices = computed(() => {
  const view = clarification.value?.view;
  if (!view) return [];
  const offered = view.options.flatMap((option) => (option.kind === "source_language" && option.langCode ? [option.langCode] : []));
  return offered.length > 0 ? offered : view.languages;
});
const answerOptions = computed(() =>
  (clarification.value?.view.options ?? []).filter((option) => !(option.kind === "source_language" && option.langCode)),
);
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);
const history = ref<TranslateResult[]>([]);

// History holds copies: keep their saved mark in step, or a reopened word shows a stale button.
const saving = useCardSave({
  current: () => result.value,
  onChanged: (saved, entryId) => updateHistory(saved, (item) => ({ ...item, savedEntryId: entryId })),
  onExpired: () => {
    staleSave.value = true;
  },
});

function isStoredResult(value: unknown): value is TranslateResult {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<TranslateResult>;
  return typeof candidate.original === "string" && Array.isArray(candidate.translations) && Array.isArray(candidate.targetLangs);
}

function loadHistory(): TranslateResult[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isStoredResult).slice(0, HISTORY_SIZE) : [];
  } catch {
    return [];
  }
}

function persistHistory(): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value));
  } catch {
    // Storage can be blocked or full; history then lasts for this page only.
  }
}

function remember(entry: TranslateResult): void {
  const key = wordKey(entry);
  // The signed card stays, so a word reopened from history can still be saved.
  history.value = [{ ...entry }, ...history.value.filter((item) => wordKey(item) !== key)].slice(0, HISTORY_SIZE);
  persistHistory();
}

function forget(entry: TranslateResult): void {
  const key = wordKey(entry);
  history.value = history.value.filter((item) => wordKey(item) !== key);
  persistHistory();
}

function clearHistory(): void {
  history.value = [];
  persistHistory();
}

// `sameCard`: the final version of the card the preview already showed. Keeping its keys lets the blocks
// carry on typing where they are; a new key remounted every block and flashed the whole card.
function show(entry: TranslateResult, sameCard = false): void {
  result.value = entry;
  saving.reset(entry);
  if (!sameCard) resultSeq.value += 1;
}

// A clarified card that arrives after the learner moved on to another word must not replace it.
function onReplace(fresh: TranslateResult): void {
  const current = result.value;
  if (busy.value || !current || wordKey(current) !== wordKey(fresh)) return;
  show(fresh);
  remember(fresh);
}

const REJECT_KEYS: Record<string, string> = {
  empty: "web.translate.rejected.empty",
  needs_text: "web.translate.rejected.needsText",
  emoji: "web.translate.rejected.emoji",
  command: "web.translate.rejected.command",
  digits: "web.translate.rejected.digits",
  tooLong: "web.translate.rejected.tooLong",
};

function resetNotices(): void {
  errorKey.value = null;
  errorParams.value = {};
  clarification.value = null;
  languageQuestion.value = null;
  otherLanguage.value = null;
  staleSave.value = false;
  limit.value = null;
}

// A new card always opens at its first line, like a fresh answer in a chat app; the phone's text box stays
// unfocused after a history pick, or Android's keyboard would cover the word straight away.
function scrollToTop(): void {
  void nextTick(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  });
}

function openHistory(entry: TranslateResult): void {
  inFlight?.abort("replaced");
  resetNotices();
  show(entry);
  template.cardShown(false);
  scrollToTop();
  if (!phone.value) focusInput();
}

function openFromSheet(entry: TranslateResult): void {
  historyOpen.value = false;
  openHistory(entry);
}

// A synonym is a word of its own: its card, in the language it was shown in. The box shows the word, so a failed
// search can be retried or edited, as one typed in.
function searchSynonym(word: string, lang: string): void {
  text.value = word;
  void answer(word, { sourceLang: lang, ...(isOwnLanguage(lang) ? {} : { once: true }) });
}

function translateAgain(): void {
  const current = result.value;
  if (!current) return;
  const once = isOwnLanguage(current.sourceLang) ? {} : { once: true };
  void answer(current.original, { sourceLang: current.sourceLang, ...(current.context ? { context: current.context } : {}), ...once });
}

function openTemplate(): void {
  templateOpen.value = true;
  void template.load();
}

function translateWithNewParts(): void {
  templateOpen.value = false;
  translateAgain();
}

function updateHistory(entry: TranslateResult, change: (item: TranslateResult) => TranslateResult): void {
  const key = wordKey(entry);
  history.value = history.value.map((item) => (wordKey(item) === key ? change(item) : item));
  persistHistory();
}

// The question above already offered to add the language; "once" means once, with no second question after.
async function translateOnce(value: string, lang: string): Promise<void> {
  await answer(value, { sourceLang: lang, once: true });
}

async function submit(): Promise<void> {
  await answer(text.value.trim(), {});
}

/** Mirrors the bot's clarify buttons: each answer re-runs the translation with what the user chose. */
function pick(option: ClarificationOption): void {
  const pending = clarification.value;
  if (!pending) return;
  const sourceLang = option.langCode ?? pending.view.sourceLang;
  if (option.kind === "typo_correction" && option.correctedText) {
    text.value = option.correctedText;
    void answer(option.correctedText, { sourceLang, asWritten: true });
  } else if (option.kind === "translate_as_written") {
    void answer(pending.text, { sourceLang, asWritten: true });
  } else {
    void answer(pending.text, { sourceLang, context: `${option.label ?? option.value}: ${option.value}` });
  }
}

/** A meaning picked on the card: the same word again, made for that sense, in the language the card was in. */
function pickSense(anchor: string): void {
  const current = result.value;
  if (!current) return;
  // A card translated once, from a language the learner did not save, re-runs once too.
  const once = isOwnLanguage(current.sourceLang) ? {} : { once: true };
  void answer(current.original, { sourceLang: current.sourceLang, ...once, sense: anchor });
}

const cardArea = ref<HTMLElement | null>(null);

// On a phone the box fills the screen and the card starts below it: the card comes up once, as the word is sent, with
// every place already held; scrolling again when the translation landed was a second jump under the reader's eyes.
function revealCard(): void {
  composer.value?.el?.blur();
  void nextTick(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cardArea.value?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  });
}

function cancelTranslation(): void {
  inFlight?.abort("cancelled");
}

async function answer(value: string, choice: TranslateAnswer): Promise<void> {
  if (busy.value || value === "") return;
  busy.value = true;
  asked.value = value;
  // One move, as the word is sent: the phone brings the card up and lets the keyboard go (it covers the answer, a
  // question back or an error); a computer opens the page at its top, where the box and the card's first line are.
  if (phone.value) revealCard();
  else scrollToTop();
  const controller = new AbortController();
  inFlight = controller;
  const timer = setTimeout(() => controller.abort("timeout"), CLIENT_TIMEOUT_MS);
  // The card on screen stays while a word fails for a passing reason; only a question about the word replaces it.
  const previous = result.value;
  preview.value = null;
  resetNotices();
  haptic("tap");
  // A new word starts with fresh blocks, so no state (an open "more", a copied tick) carries over: now, or when it
  // takes the place of the word held on screen.
  if (!stale.value) resultSeq.value += 1;
  // A preview can repeat the card unchanged; only a piece that is new on screen ticks.
  let pieces = 0;
  try {
    const fresh = await api.translateProgressive(value, choice, (partial) => {
      const held = stale.value;
      preview.value = partial;
      if (held && !stale.value) resultSeq.value += 1;
      const landed = cardPieces(partial);
      if (landed > pieces) haptic("tick");
      pieces = landed;
    }, controller.signal);
    // A history pick made while this was in flight already owns the screen.
    if (controller.signal.aborted) return;
    show(fresh, !stale.value);
    template.cardShown(true);
    haptic("success");
    remember(fresh);
    // Only on success: a failed or clarifying answer keeps the text so the user can retry or edit it.
    text.value = "";
  } catch (error) {
    const refused = lockedFeature(error);
    if (controller.signal.reason === "replaced") return;
    result.value = previous;
    if (controller.signal.aborted) {
      if (controller.signal.reason === "timeout") errorKey.value = "web.translate.timeout";
    } else if (error instanceof ApiError && error.status === 429 && error.code === "limit") {
      result.value = null;
      limit.value = { reason: error.body.reason === "daily_ceiling" ? "daily_ceiling" : "plan", resetAt: error.body.resetAt };
    } else if (error instanceof ApiError && error.code === "needs_language" && error.body.languages?.length) {
      result.value = null;
      languageQuestion.value = {
        text: error.body.text ?? value,
        kind: error.body.kind ?? "ambiguous",
        languages: error.body.languages,
      };
    } else if (error instanceof ApiError && error.code === "add_language" && error.body.lang) {
      result.value = null;
      otherLanguage.value = {
        lang: error.body.lang,
        supported: error.body.supported === true,
        text: error.body.text ?? value,
        languages: error.body.languages ?? [],
      };
    } else if (error instanceof ApiError && error.code === "max_languages") {
      errorKey.value = "web.translate.maxLanguages";
      errorParams.value = { max: error.body.limit ?? 0 };
    } else if (error instanceof ApiError && error.code === "rejected") {
      errorKey.value = REJECT_KEYS[error.body.reason ?? ""] ?? "web.common.error";
      errorParams.value = { max: error.body.maxLength ?? MAX_LENGTH };
    } else if (error instanceof ApiError && error.code === "no_languages") {
      errorKey.value = "web.translate.noLanguages";
    } else if (error instanceof ApiError && error.code === "needs_clarification" && error.body.message) {
      result.value = null;
      clarification.value = {
        text: value,
        view: {
          message: error.body.message,
          sourceLang: error.body.sourceLang ?? "",
          options: error.body.options ?? [],
          languages: error.body.languages ?? [],
        },
      };
    } else if (error instanceof ApiError && error.code === "needs_clarification") {
      errorKey.value = "web.translate.clarify";
    } else if (error instanceof ApiError && error.code === "timeout") {
      errorKey.value = "web.translate.timeout";
    } else if (error instanceof ApiError && error.code === "no_more_meanings") {
      errorKey.value = "web.explore.noMoreMeanings";
    } else if (refused) {
      showPlansFor(refused);
    } else {
      errorKey.value = "web.common.error";
    }
    // A question back (which language, which meaning) is a turn of the talk, not a failure: only a dead end buzzes.
    if (errorKey.value || limit.value) haptic("error");
  } finally {
    clearTimeout(timer);
    if (inFlight === controller) inFlight = null;
    busy.value = false;
    preview.value = null;
    // Focusing the box again would raise the phone's keyboard over whatever came back; a tap on the box brings it.
    if (!phone.value) focusInput();
  }
}

onMounted(() => {
  history.value = loadHistory();
  // A Learn page hands a phrase over as ?q= (the expression's "to dictionary"), as the bot's notif:tr translates it.
  if (earlyFocused.value) {
    focusInput();
    requestAnimationFrame(() => composer.value?.el?.setSelectionRange(text.value.length, text.value.length));
  }
  // The phone's share sheet lands here too (manifest share_target), with the text in ?q= or ?title=.
  const handed = sharedText(new URLSearchParams(window.location.search));
  if (handed) {
    // Off the address bar, or a reload or a shared link would translate the same text again.
    window.history.replaceState(window.history.state, "", window.location.pathname);
    text.value = handed;
    void submit();
  }
});
</script>
