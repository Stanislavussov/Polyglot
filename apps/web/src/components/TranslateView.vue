<template>
  <section>
    <!-- The page needs no visible title: the greeting and the box say what it is for. -->
    <h1 class="sr-only">{{ t("web.translate.title") }}</h1>
    <!-- One frame for all three modes: the action row, the greeting and then the box, so the box stays exactly where it
         was when the mode changes. Only the row's button differs: history (phones), a new mentor topic, or none. -->
    <div class="flex min-h-11 items-center justify-end gap-2">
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
    <MentorChat v-show="mode === 'mentor'" id="translate-mentor-input" ref="mentorChat" v-model:question="text" class="mt-4" :toolbar="false">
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
        :busy="busy"
        :voice="recording ? 'recording' : transcribing ? 'processing' : null"
        @submit="submit()"
        @voice-send="finishRecording(true)"
      >
        <template #tools>
          <ModeMenu :model-value="mode" :disabled="busy || recording || transcribing" @update:model-value="setMode" @chosen="focusInput()" />
          <!-- Idle: the mic. Recording: Stop puts the words into the box to check first; the send button sends at once. -->
          <button
            v-if="voiceAvailable"
            type="button"
            class="grid size-11 shrink-0 place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            :class="recording ? 'bg-surface-muted text-ink hover:bg-primary-soft' : 'text-ink-muted hover:bg-surface-muted hover:text-ink'"
            :aria-label="recording ? t('web.voice.stop') : t('web.voice.record')"
            :title="recording ? t('web.voice.stop') : t('web.voice.record')"
            :disabled="busy || transcribing"
            @mousedown.prevent
            @click="recording ? finishRecording(false) : startRecording()"
          >
            <Square v-if="recording" class="size-5" fill="currentColor" aria-hidden="true" /><Mic v-else class="size-5" aria-hidden="true" />
          </button>
        </template>
        <template #voice>
          <VoiceWave
            :level="voiceLevel"
            :processing="transcribing"
            :label="transcribing ? t('web.voice.processing') : t('web.voice.listening')"
          />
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
          <div v-else-if="otherLanguage" role="alert" class="space-y-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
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
            <a v-if="otherLanguage.supported" href="/settings/" class="inline-flex min-h-11 items-center font-semibold underline">
              {{ t("web.translate.openSettings") }}
            </a>
          </div>
          <!-- A one-off translation leaves the settings alone; only this explicit Save keeps the language. -->
          <div v-else-if="onceLang" role="status" class="space-y-2 rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
            <p><LangFlag :code="onceLang" /> {{ t("web.translate.keepLanguage", { lang: languageName(onceLang) }) }}</p>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn-primary" :disabled="keepPending" @click="keepLanguage(onceLang)">
                {{ t("web.translate.keepLanguageSave", { lang: languageName(onceLang) }) }}
              </button>
              <button type="button" class="btn-secondary" :disabled="keepPending" @click="onceLang = null">
                {{ t("web.translate.keepLanguageLater") }}
              </button>
            </div>
          </div>
          <p v-else-if="errorKey" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {{ t(errorKey, errorParams) }}
          </p>
        </template>
        <!-- Touch keyboards have no Shift+Enter, so the hint only misleads there. -->
        <p class="mt-2 hidden truncate px-3 text-sm text-ink-muted md:block [@media(pointer:coarse)]:hidden">{{ t("web.translate.hint") }}</p>
      </ComposerCard>

      <div ref="cardArea" class="min-w-0 scroll-mt-4 xl:col-start-1 xl:row-start-2" aria-live="polite">

        <TranslateSkeleton v-if="busy && !preview" :label="loaderText || t('web.translate.loading')" />

        <article v-else-if="card" class="card space-y-5" :aria-busy="pending">
          <header class="space-y-3">
            <div class="flex min-h-9 items-center justify-between gap-2">
            <div class="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
              <LangBadge :code="card.sourceLang" />
              <!-- Target languages as an overlapping stack: names live in the tooltip and for screen readers. -->
              <span class="flex shrink-0 items-center -space-x-1.5" :title="stackLangs.map(languageName).join(', ')">
                <span v-for="code in stackLangs" :key="code" class="rounded-full ring-2 ring-surface">
                  <LangFlag :code="code" />
                  <span class="sr-only">{{ languageName(code) }}</span>
                </span>
              </span>
            </div>
            <!-- Save and "more" arrive with the final card; until then their shapes hold the place, so nothing shifts. -->
            <div v-if="pending" class="flex shrink-0 items-center gap-2" aria-hidden="true">
              <div class="skeleton h-9 w-9 rounded-full sm:w-24" />
              <div class="skeleton h-9 w-9 rounded-full sm:w-28" />
            </div>
            <div v-else class="flex shrink-0 items-center gap-2 text-sm">
              <template v-if="saveControls">
                <!-- Several dictionaries: Save asks where to; with only one it saves straight away. -->
                <DropdownMenuRoot v-if="saveState === 'unsaved' && dictionaries.length > 1">
                  <DropdownMenuTrigger :class="SAVE_BTN" :disabled="savePending" :title="t('web.translate.save')" :aria-label="t('web.translate.save')">
                    <BookmarkPlus class="size-4" stroke-width="2.5" aria-hidden="true" /><span class="hidden sm:inline">{{ t("web.translate.save") }}</span>
                  </DropdownMenuTrigger>
                  <DropdownMenuPortal>
                    <DropdownMenuContent align="end" :side-offset="8" :collision-padding="16" class="z-50 min-w-60 rounded-2xl border border-line bg-surface p-1.5 shadow-xl">
                      <DropdownMenuLabel class="px-3 pb-1 pt-2 text-sm text-ink-muted">{{ t("web.translate.saveTo") }}</DropdownMenuLabel>
                      <DropdownMenuItem
                        v-for="dictionary in dictionaries"
                        :key="dictionary.id"
                        class="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-base outline-none data-[highlighted]:bg-surface-muted"
                        @select="save(dictionary)"
                      >
                        <span class="w-6 text-center text-xl" aria-hidden="true">{{ dictionary.icon ?? "📘" }}</span>
                        <span class="min-w-0 flex-1 truncate">{{ dictionary.name }}</span>
                        <span class="text-sm text-ink-muted">{{ dictionary.count }}</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenuPortal>
                </DropdownMenuRoot>
                <SaveToggle v-else :state="saveState" :pending="savePending" @save="save()" @restore="setSaved(true)" @remove="setSaved(false)" />
              </template>
              <DropdownMenuRoot v-if="!pending && explore && explore.actions.length > 0">
                <DropdownMenuTrigger :class="EXPLORE_BTN" :title="explore.menuLabel" :aria-label="explore.menuLabel">
                  <Sparkles class="size-4" aria-hidden="true" /><span class="hidden sm:inline">{{ explore.menuLabel }}</span>
                </DropdownMenuTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuContent align="end" :side-offset="8" :collision-padding="16" :class="MENU" @close-auto-focus.prevent>
                    <!-- First: a wrong meaning is the first thing to fix, and the model already offered the others. -->
                    <ActionMenuItem v-if="sensesAction" :action="sensesAction" />
                    <ActionMenuItem v-for="action in explore.actions" :key="action.key" :action="action" />
                  </DropdownMenuContent>
                </DropdownMenuPortal>
              </DropdownMenuRoot>
            </div>
            </div>
            <WordHeadline as="h2" :text="card.sourceUsage?.headword ?? card.original" :emoji="card.emoji">
              <!-- Only with a speaker: an empty slot would still switch the headline to its speaker layout. -->
              <template v-if="speaker(card.sourceLang)" #after>
                <SpeakButton
                  :token="speaker(card.sourceLang) ?? undefined"
                  :lang="card.sourceLang"
                  :text="card.sourceUsage?.headword ?? card.original"
                  :access="card.audio?.access ?? 'off'"
                  @notice="(key) => (audioNotice = key)"
                />
              </template>
            </WordHeadline>
            <!-- Synonyms in the learned language sit right under the word they belong to, above any translation. -->
            <ul v-if="card.sourceUsage && card.sourceUsage.synonyms.length > 0" class="flex flex-wrap gap-2 text-sm" :aria-label="t('web.translate.synonyms')">
              <li v-for="synonym in card.sourceUsage.synonyms" :key="synonym" class="stream-in rounded-full bg-primary-soft px-3 py-1 text-primary-soft-fg">
                {{ synonym }}
              </li>
            </ul>
            <TranslationBlock
              v-if="leadNative && !explore?.retranslating"
              :key="`${resultSeq}:${leadNative.lang}`"
              :translation="leadNative"
              id-prefix="translate"
              lead
              stream
            />
            <!-- Everything about the word in its own language sits with the word, above the translations. -->
            <template v-if="card.sourceUsage">
              <div class="stream-in space-y-2 rounded-xl bg-surface-muted px-4 py-3 text-sm">
                <p><StreamText :text="card.sourceUsage.explanation" /></p>
                <ExampleList :examples="card.sourceUsage.examples" stream />
              </div>
            </template>

            <div v-if="card.correction" class="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
              <p class="font-semibold">{{ t("web.translate.corrected", { corrected: card.correction.corrected }) }}</p>
              <p class="mt-1">{{ card.correction.explanation || t("web.translate.typoFixed", { word: card.correction.original }) }}</p>
            </div>
            <p v-if="card.unverified" class="flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
              <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {{ t("web.translate.unverified") }}
            </p>
            <p v-if="audioNotice" role="status" class="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t(audioNotice) }}</p>
          </header>

          <MonsterLoader v-if="explore?.retranslating" compact :label="t('web.translate.loading')" />
          <template v-else>
          <TranslationBlock
            v-if="split.native && !leadNative"
            :key="`${resultSeq}:${split.native.lang}`"
            :translation="split.native"
            id-prefix="translate"
            stream
          />

          <div v-if="card.nativeMeaning" class="space-y-3">
            <p v-if="card.nativeMeaning" class="text-base">
              <!-- Vue drops the line break between two elements, so the space after the colon is written out. -->
              <span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span>{{ " " }}<StreamText :text="card.nativeMeaning" />
            </p>

          </div>

          <TranslationBlock
            v-for="translation in split.others"
            :key="`${resultSeq}:${translation.lang}`"
            :translation="translation"
            id-prefix="translate"
            stream
          >
            <template #speak>
              <SpeakButton
                v-if="speaker(translation.lang)"
                :token="speaker(translation.lang) ?? undefined"
                :lang="translation.lang"
                :text="translation.text"
                :access="card.audio?.access ?? 'off'"
                @notice="(key) => (audioNotice = key)"
              />
            </template>
          </TranslationBlock>

          </template>

          <!-- The card so far is not checked yet: the rest is still on its way, and Save waits for the final card. -->
          <MonsterThinking v-if="pending" :label="loaderText || t('web.translate.loading')" />
          <CardExplore v-else ref="explore" :result="card" @replace="onReplace" />

        </article>
        <TranslateGreeting v-else-if="phone" />
      </div>

      <TranslateHistory
        v-if="!phone"
        class="card xl:col-start-2 xl:row-span-2 xl:row-start-1"
        titled
        :items="history"
        :key-of="historyKey"
        @open="openHistory"
        @forget="forget"
        @clear="clearHistory"
      />
    </div>

    <CardSensesSheet
      v-if="card"
      :open="sensesOpen"
      :word="card.sourceUsage?.headword ?? card.original"
      :senses="card.senses"
      :disabled="busy || explore?.retranslating"
      @pick="onSensePicked"
      @close="sensesOpen = false"
    />
    <BottomSheet :open="historyOpen" @close="historyOpen = false">
      <template #title>{{ t("web.translate.recent") }}</template>
      <TranslateHistory :items="history" :key-of="historyKey" @open="openFromSheet" @forget="forget" @clear="clearHistory" />
    </BottomSheet>
    </template>
  </section>
</template>

<script setup lang="ts">
import SaveToggle from "./word/SaveToggle.vue";
import WordHeadline from "./word/WordHeadline.vue";
import LangBadge from "./LangBadge.vue";
import LangFlag from "./LangFlag.vue";
import { BookmarkPlus, History, Mic, RefreshCw, Sparkles, Square, TriangleAlert } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { usePhoneLayout } from "../lib/mobile-dock";
import { haptic } from "../lib/haptics";
import { useLoaderText } from "../lib/use-loader-text";
import { captureEarlyInput, earlyFocused, earlyText } from "../lib/early-input";
import { toast } from "../lib/toast";
import { useMainInput } from "../lib/use-main-input";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { splitNative } from "../lib/card-order";
import { isOwnLanguage, languageName, saveSettings, settings } from "../lib/settings-store";
import { cardPieces, showsTranslation } from "../lib/card-reveal";
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import type { Clarification, ClarificationOption, Dictionary, TranslateAnswer, TranslateResult } from "../lib/types";
import { startWavRecording, type WavRecording } from "../lib/wav-recorder";
import { type BarAction, MENU } from "../lib/action-bar";
import { SAVE_BTN, type SaveState } from "../lib/save-button";
import ActionMenuItem from "./ActionMenuItem.vue";
import CardExplore from "./CardExplore.vue";
import CardSensesSheet from "./CardSensesSheet.vue";
import ComposerCard from "./ComposerCard.vue";
import VoiceWave from "./VoiceWave.vue";
import StreamText from "./StreamText.vue";
import TranslateSkeleton from "./TranslateSkeleton.vue";
import MonsterThinking from "./MonsterThinking.vue";
import ExampleList from "./ExampleList.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TranslateGreeting from "./TranslateGreeting.vue";
import TranslationBlock from "./TranslationBlock.vue";
import SpeakButton from "./SpeakButton.vue";
import TranslateHistory from "./TranslateHistory.vue";
import BottomSheet from "./BottomSheet.vue";
import MentorChat from "./MentorChat.vue";
import GrammarCheck from "./GrammarCheck.vue";
import MentorNewTopic from "./MentorNewTopic.vue";
import ModeMenu from "./ModeMenu.vue";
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
const loaderText = useLoaderText(busy);
const result = ref<TranslateResult | null>(null);
// The card as it settles during a request; `card` is what the page shows.
const preview = ref<TranslateResult | null>(null);
// Each new wait phrase ("looking in the dictionary…") is a step of the search: a light tick says it is still going.
// Once the translation shows, the streamed pieces tick instead.
watch(loaderText, (phrase) => {
  if (phrase && busy.value && !(preview.value && showsTranslation(preview.value))) haptic("tick");
});
const pending = computed(() => busy.value && preview.value !== null);
const card = computed(() => (busy.value ? preview.value : result.value));
// The token the server signed for a language's speaker; none where tapping could not play.
function speaker(lang: string): string | null {
  const audio = card.value?.audio;
  return audio && audio.access !== "off" ? (audio.speakers[lang] ?? null) : null;
}
const audioNotice = ref<string | null>(null);
const sensesOpen = ref(false);
// First in the card's menu: a wrong meaning is the first thing to fix, and the model already offered the others.
const sensesAction = computed<BarAction | null>(() =>
  (card.value?.senses?.items.length ?? 0) > 1
    ? { key: "senses", label: t("web.translate.otherSenses"), icon: RefreshCw, hue: "green", onSelect: () => (sensesOpen.value = true) }
    : null,
);
const errorKey = ref<string | null>(null);
const errorParams = ref<Record<string, string | number>>({});
const languageQuestion = ref<{ text: string; kind: "ambiguous" | "unrecognized"; languages: string[] } | null>(null);
const otherLanguage = ref<{ lang: string; supported: boolean; text: string; languages: string[] } | null>(null);
// The language of the card just translated once: the offer to keep it stays until answered or a new word.
const onceLang = ref<string | null>(null);
const keepPending = ref(false);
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
// Bumped per shown result so each card opens folded, even when the same word is shown again.
const resultSeq = ref(0);
const saveState = ref<SaveState>("unsaved");
const savePending = ref(false);

const split = computed(() => splitNative(card.value?.translations ?? [], settings.value?.nativeLang));
// From a language being learned, the native translation is the answer: it goes straight under the word, unlabelled.
const leadNative = computed(() => (card.value && split.value.native && card.value.sourceLang !== split.value.native.lang ? split.value.native : null));
const stackLangs = computed(() => (card.value?.targetLangs ?? []).filter((code) => code !== leadNative.value?.lang));
const saveControls = computed(
  () => !pending.value && !!result.value && (result.value.savedEntryId != null || !!result.value.saveToken),
);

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

function historyKey(item: TranslateResult): string {
  return `${item.sourceLang}:${item.original.toLowerCase()}`;
}

function remember(entry: TranslateResult): void {
  const key = historyKey(entry);
  // The signed card stays, so a word reopened from history can still be saved.
  history.value = [{ ...entry }, ...history.value.filter((item) => historyKey(item) !== key)].slice(0, HISTORY_SIZE);
  persistHistory();
}

function forget(entry: TranslateResult): void {
  const key = historyKey(entry);
  history.value = history.value.filter((item) => historyKey(item) !== key);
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
  audioNotice.value = null;
  saveState.value = entry.savedEntryId != null ? "saved" : "unsaved";
  if (!sameCard) resultSeq.value += 1;
}

function onReplace(fresh: TranslateResult): void {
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
  onceLang.value = null;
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
  resetNotices();
  show(entry);
  scrollToTop();
  if (!phone.value) focusInput();
}

function openFromSheet(entry: TranslateResult): void {
  historyOpen.value = false;
  openHistory(entry);
}

// Icon-only on a phone, labelled where there is room: the sparkles say "more about this word".
const EXPLORE_BTN = "btn-secondary !min-h-9 min-w-9 gap-1.5 !px-2 !text-sm";
const explore = ref<InstanceType<typeof CardExplore> | null>(null);
const dictionaries = ref<Dictionary[]>([]);

async function loadDictionaries(): Promise<void> {
  try {
    dictionaries.value = (await api.dictionaries()).items;
  } catch {
    dictionaries.value = []; // the plain Save still works without the list
  }
}

// Every saved word lives in the default list; a chosen other list is added on top, as the bot's "add to" does.
async function save(target?: Dictionary): Promise<void> {
  const current = result.value;
  if (!current?.saveToken || savePending.value) return;
  savePending.value = true;
  errorKey.value = null;
  try {
    const { entryId } = await api.saveTranslation(current.saveToken);
    if (target && !target.isDefault) await api.placeEntry(entryId, target.id);
    current.savedEntryId = entryId;
    saveState.value = "saved";
    markHistory(current, entryId);
    toast(t("web.translate.savedToDictionary"));
    haptic("success");
  } catch {
    errorKey.value = "web.common.error";
    haptic("error");
  } finally {
    savePending.value = false;
  }
}

// History holds copies: keep their saved mark in step, or a reopened word shows a stale button.
function markHistory(entry: TranslateResult, entryId: number | null): void {
  const key = historyKey(entry);
  history.value = history.value.map((item) => (historyKey(item) === key ? { ...item, savedEntryId: entryId } : item));
  persistHistory();
}

async function setSaved(saved: boolean): Promise<void> {
  const entryId = result.value?.savedEntryId;
  if (entryId == null || savePending.value) return;
  savePending.value = true;
  errorKey.value = null;
  try {
    await (saved ? api.restoreEntry(entryId) : api.removeEntry(entryId));
    saveState.value = saved ? "saved" : "removed";
    if (result.value) markHistory(result.value, saved ? entryId : null);
    toast(t(saved ? "web.translate.savedToDictionary" : "web.translate.removed"));
    haptic(saved ? "success" : "tap");
  } catch {
    errorKey.value = "web.common.error";
    haptic("error");
  } finally {
    savePending.value = false;
  }
}



const voiceAvailable = ref(typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia !== undefined);
const recording = ref(false);
const transcribing = ref(false);
let recorder: WavRecording | null = null;

const VOICE_ERRORS: Record<string, string> = {
  feature_locked: "web.voice.locked",
  voice_too_long: "web.voice.tooLong",
};

function voiceLevel(): number {
  return recorder?.level() ?? 0;
}

async function startRecording(): Promise<void> {
  resetNotices();
  try {
    recorder = await startWavRecording();
    recording.value = true;
  } catch {
    errorKey.value = "web.voice.denied";
  }
}

// Same path as the bot's voice message: the transcript goes through the ordinary translation.
// Without `sendNow` the words only land in the box, so the learner can fix a misheard word first.
async function finishRecording(sendNow: boolean): Promise<void> {
  const active = recorder;
  if (!active) return;
  recorder = null;
  recording.value = false;
  transcribing.value = true;
  try {
    const { text: spoken } = await api.transcribe(await active.stop());
    text.value = spoken;
    if (sendNow) await answer(spoken, {});
    else focusInput();
  } catch (error) {
    if (error instanceof ApiError && error.code === "voice_off") voiceAvailable.value = false;
    errorKey.value = (error instanceof ApiError && VOICE_ERRORS[error.code ?? ""]) || "web.voice.failed";
    errorParams.value = { max: error instanceof ApiError ? (error.body.max ?? 0) : 0 };
  } finally {
    transcribing.value = false;
  }
}

onBeforeUnmount(() => recorder?.cancel());

async function translateOnce(value: string, lang: string): Promise<void> {
  await answer(value, { sourceLang: lang, once: true });
  if (result.value?.sourceLang === lang) onceLang.value = lang;
}

async function keepLanguage(lang: string): Promise<void> {
  const current = settings.value;
  if (!current || keepPending.value) return;
  const learning = current.learningLangs.filter((code) => code !== current.nativeLang);
  if (learning.length >= MAX_LEARNING_LANGS) {
    onceLang.value = null;
    errorKey.value = "web.translate.maxLanguages";
    errorParams.value = { max: MAX_LEARNING_LANGS };
    return;
  }
  keepPending.value = true;
  try {
    await saveSettings({ learningLangs: [...learning, lang] });
    onceLang.value = null;
    toast(t("web.translate.languageKept", { lang: languageName(lang) }));
  } catch {
    errorKey.value = "web.common.error";
    onceLang.value = null;
  } finally {
    keepPending.value = false;
  }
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

function onSensePicked(anchor: string): void {
  sensesOpen.value = false;
  pickSense(anchor);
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

// On a phone the box fills the screen and the card starts below it: once there is a translation to read, bring the card
// up and let the keyboard go, or the learner keeps looking at their own text.
function revealCard(): void {
  composer.value?.el?.blur();
  void nextTick(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cardArea.value?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  });
}

async function answer(value: string, choice: TranslateAnswer): Promise<void> {
  if (busy.value || value === "") return;
  busy.value = true;
  preview.value = null;
  resetNotices();
  haptic("tap");
  // A new word starts with fresh blocks, so no state (an open "more", a copied tick) carries over.
  resultSeq.value += 1;
  // Once per answer: a learner who scrolls on while the card streams in is not pulled back.
  let revealed = false;
  // A preview can repeat the card unchanged; only a piece that is new on screen ticks.
  let pieces = 0;
  try {
    const fresh = await api.translateProgressive(value, choice, (partial) => {
      preview.value = partial;
      const landed = cardPieces(partial);
      if (landed > pieces) haptic("tick");
      pieces = landed;
      if (phone.value && !revealed && showsTranslation(partial)) {
        revealed = true;
        revealCard();
      }
    });
    show(fresh, true);
    haptic("success");
    remember(fresh);
    if (!phone.value) scrollToTop();
    else if (!revealed) {
      revealed = true;
      revealCard();
    }
    // Only on success: a failed or clarifying answer keeps the text so the user can retry or edit it.
    text.value = "";
  } catch (error) {
    result.value = null;
    if (error instanceof ApiError && error.status === 429 && error.code === "limit") {
      limit.value = { reason: error.body.reason === "daily_ceiling" ? "daily_ceiling" : "plan", resetAt: error.body.resetAt };
    } else if (error instanceof ApiError && error.code === "needs_language" && error.body.languages?.length) {
      languageQuestion.value = {
        text: error.body.text ?? value,
        kind: error.body.kind ?? "ambiguous",
        languages: error.body.languages,
      };
    } else if (error instanceof ApiError && error.code === "add_language" && error.body.lang) {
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
    } else if (error instanceof ApiError && error.code === "feature_locked") {
      errorKey.value = "web.explore.lockedHint";
    } else {
      errorKey.value = "web.common.error";
    }
    // A question back (which language, which meaning) is a turn of the talk, not a failure: only a dead end buzzes.
    if (errorKey.value || limit.value) haptic("error");
  } finally {
    busy.value = false;
    preview.value = null;
    // Focusing the box again would raise the phone's keyboard over the card just brought into view.
    if (!revealed) focusInput();
  }
}

onMounted(() => {
  void loadDictionaries();
  history.value = loadHistory();
  // A Learn page hands a phrase over as ?q= (the expression's "to dictionary"), as the bot's notif:tr translates it.
  if (earlyFocused.value) {
    focusInput();
    requestAnimationFrame(() => composer.value?.el?.setSelectionRange(text.value.length, text.value.length));
  }
  // The phone's share sheet lands here too (manifest share_target), with the text in ?q= or ?title=.
  const handed = sharedText(new URLSearchParams(window.location.search));
  if (handed) {
    text.value = handed;
    void submit();
  }
});
</script>
