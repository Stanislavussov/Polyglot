<template>
  <section>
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

        <!-- One card from the first frame to the last: every block and button has its place before its content lands, so
             the card fills in instead of being swapped and pushed around (task 91). -->
        <article v-if="card || busy" :class="['card space-y-5 transition-opacity duration-300', { 'opacity-60': stale }]" :aria-busy="waiting">
          <header class="space-y-3">
            <div class="flex min-h-9 items-center justify-between gap-2">
              <div class="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
                <LangBadge v-if="card" yielding :code="card.sourceLang" />
                <div v-else class="flex h-9 items-center gap-2" aria-hidden="true">
                  <div class="skeleton size-5 rounded-md" />
                  <div class="skeleton h-3.5 w-20 rounded-full" />
                </div>
                <!-- Sound sits by the language, on every card: you want to hear the word while reading it. -->
                <SpeakButton
                  v-if="card && speakable(card.sourceLang)"
                  v-bind="speakSource(card.sourceLang)"
                  :text="card.sourceUsage?.headword ?? card.original"
                  @locked="showPlansFor"
                  @notice="toast(t($event))"
                />
                <button v-else-if="waiting && !sentenceLike" type="button" class="btn-icon" disabled :title="t('web.audio.listen')" :aria-label="t('web.audio.listen')">
                  <Volume2 class="size-4" aria-hidden="true" />
                </button>
              </div>
              <div class="flex shrink-0 items-center gap-2 text-sm">
                <template v-if="saveControls">
                  <!-- Several dictionaries: Save asks where to; with only one it saves straight away. -->
                  <DropdownMenuRoot v-if="saveState === 'unsaved' && dictionaries.length > 1">
                    <DropdownMenuTrigger as-child :disabled="savePending">
                      <SaveButton />
                    </DropdownMenuTrigger>
                    <DropdownMenuPortal>
                      <DropdownMenuContent align="end" :side-offset="8" :collision-padding="16" class="z-50 min-w-60 menu p-1.5">
                        <DropdownMenuLabel class="px-3 pb-1 pt-2 text-sm text-ink-muted">{{ t("web.translate.saveTo") }}</DropdownMenuLabel>
                        <DropdownMenuItem
                          v-for="dictionary in dictionaries"
                          :key="dictionary.id"
                          class="menu-item !text-base"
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
                <!-- Shown from the start but not pressable: the card being typed out is not checked yet, and Save needs the final one. -->
                <SaveButton v-else-if="waiting && !sentenceLike" disabled />
                <!-- Other meanings first: a wrong meaning is the first thing to fix, and the model already offered the others. -->
                <WordExploreMenu v-if="!busy" :explore="explore" :lead="sensesAction ? [sensesAction] : []" />
                <button v-else type="button" class="btn-icon" disabled :title="explore.menuLabel.value" :aria-label="explore.menuLabel.value">
                  <Sparkles class="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <!-- Blocks that glide in carry their gap inside (!mt-0 + pt-3): the header's space-y margin popped in at once.
                 A fix to the word itself comes first: it says which word the card is about. It rides the very first part of
                 the stream, when only placeholders are on screen, and glides them down rather than pushing. -->
            <Transition name="collapse">
              <div v-if="card?.correction" class="collapse-box !mt-0">
                <div><div class="pt-3">
                  <div class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
                    <p class="font-semibold">{{ t("web.translate.corrected", { corrected: card.correction.corrected }) }}</p>
                    <p class="mt-1">{{ card.correction.explanation || t("web.translate.typoFixed", { word: card.correction.original }) }}</p>
                  </div>
                </div></div>
              </div>
            </Transition>
            <!-- The check that flags a card runs last, so this one glides in instead of jumping. -->
            <Transition name="collapse">
              <div v-if="card?.unverified" class="collapse-box !mt-0">
                <div><div class="pt-3">
                  <p class="flex items-start gap-2 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
                    <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {{ t("web.translate.unverified") }}
                  </p>
                </div></div>
              </div>
            </Transition>

            <!-- While a word's card streams, the monster waits in the emoji's place beside the word — the top of the card,
                 where the eye starts — and the emoji takes the same place when the card is done, so nothing moves.
                 The placeholder folds shut as the word opens in its place: a long word on a phone takes three lines and
                 pushed everything under it down at once. -->
            <Transition name="collapse">
              <div v-if="card" class="collapse-box !mt-0">
                <div><div class="pt-3">
                  <WordHeadline as="h2" :text="card.sourceUsage?.headword ?? card.original" :emoji="card.emoji" :reserve-icon="waiting && !sentenceLike">
                    <template v-if="waiting && !sentenceLike" #icon><MonsterThinking size="sm" :mood="mood" /></template>
                  </WordHeadline>
                </div></div>
              </div>
              <div v-else class="collapse-box !mt-0">
                <div><div class="pt-3">
                  <div class="flex min-w-0 items-start gap-3">
                    <span v-if="!sentenceLike" class="grid min-w-6 shrink-0 place-items-center"><MonsterThinking size="sm" :mood="mood" /></span>
                    <div class="flex h-7 flex-1 items-center" aria-hidden="true"><div class="skeleton h-6 w-2/5 max-w-48 rounded-full" /></div>
                  </div>
                </div></div>
              </div>
            </Transition>
            <!-- Synonyms belong to the word itself, so they sit under it, outside the translations. They land with the
                 translations, so their place is held until then; the placeholder folds shut as they open in its place,
                 so long ones that take more rows grow the card smoothly instead of pushing the meaning down at once. -->
            <Transition name="collapse">
              <div v-if="sourceSynonyms.length > 0" class="collapse-box !mt-0">
                <div><SynonymList class="pt-3" :synonyms="sourceSynonyms" stream :pickable="!waiting" @pick="searchSynonym($event, card?.sourceLang)" /></div>
              </div>
              <div v-else-if="waiting && !sentenceLike && rows.length === 0" class="collapse-box !mt-0" aria-hidden="true">
                <div><div class="pt-3">
                  <div class="mb-1.5 flex h-[1.375rem] items-center"><div class="skeleton h-3.5 w-20 rounded-full" /></div>
                  <div class="flex h-[2.125rem] gap-2">
                    <div class="skeleton h-full w-16 rounded-lg" />
                    <div class="skeleton h-full w-20 rounded-lg" />
                  </div>
                </div></div>
              </div>
            </Transition>
            <!-- What the word means, in full; the note about it and its examples fold under "About this word". -->
            <NativeMeaningBlock
              v-if="!sentenceLike"
              :key="resultSeq"
              :meaning="card?.nativeMeaning ?? null"
              :usage="card?.sourceUsage ?? null"
              stream
              :pending="waiting"
              :lazy="details.stateOf(SOURCE_PART)"
              @load="details.load(SOURCE_PART)"
            />
            <!-- The word's history belongs with its meaning, not under the translations. Its place is held from the first
                 frame. -->
            <Transition name="collapse">
              <div v-if="etymologyShown" class="collapse-box !mt-0">
                <div><div class="pt-2"><WordEtymology :explore="explore" :pending="waiting" /></div></div>
              </div>
            </Transition>
          </header>

          <!-- Every translation in one place: the word in each of the learner's languages with its synonyms, the answer
                 on top, and its notes and examples folded right under it. Rows glide in as their words land; keyed by
                 the word, so a new card replaces the old rows at once (folding them shut while new ones opened
                 stretched the card and shrank it back). -->
            <TransitionGroup :key="resultSeq" tag="div" name="collapse" class="divide-y divide-line rounded-2xl bg-surface-muted px-4">
              <div v-for="translation in rows" :key="`${resultSeq}:${translation.lang}`" class="collapse-box">
                <!-- Padding inside the folding child: on the box itself it stayed when the row folded shut, then snapped. -->
                <div><TranslationBlock class="py-4" :translation="translation" part="fold" stream :pending="waiting" :pickable="!waiting" :lazy="details.stateOf(translation.lang)" @load="details.load(translation.lang)" @pick-synonym="searchSynonym">
                  <template #speak>
                    <SpeakButton v-if="speakable(translation.lang)" v-bind="speakSource(translation.lang)" :text="translation.text" @locked="showPlansFor" @notice="toast(t($event))" />
                    <button v-else-if="waiting" type="button" class="btn-icon" disabled :title="t('web.audio.listen')" :aria-label="t('web.audio.listen')">
                      <Volume2 class="size-4" aria-hidden="true" />
                    </button>
                  </template>
                </TranslationBlock></div>
              </div>
              <div v-if="rows.length === 0 && waiting" :key="`${resultSeq}:wait`" class="collapse-box">
                <div><TranslationPlaceholder class="py-4" :label="loaderText || t('web.translate.loading')" :monster="sentenceLike" :mood="mood" /></div>
              </div>
            </TransitionGroup>

          <WordExplorePanel v-if="!busy" :explore="explore" />
          <!-- Last and quiet: what the card shows is settled once it has been read. A sentence has no parts to choose. -->
          <div v-if="!sentenceLike" class="!mt-2 -mb-2 flex justify-end">
            <button type="button" class="filter-reset -mr-3 gap-2" :disabled="waiting" @click="openTemplate">
              <SlidersHorizontal class="size-4" aria-hidden="true" />{{ t("web.template.customize") }}
            </button>
          </div>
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
      :disabled="busy || retranslating"
      @pick="onSensePicked"
      @close="sensesOpen = false"
    />
    <CardTemplateSheet :open="templateOpen" :template="template" @close="templateOpen = false" @again="translateWithNewParts" />
    <BottomSheet :open="historyOpen" @close="historyOpen = false">
      <template #title>{{ t("web.translate.recent") }}</template>
      <TranslateHistory :items="history" :key-of="historyKey" @open="openFromSheet" @forget="forget" @clear="clearHistory" />
    </BottomSheet>
    </template>
  </section>
</template>

<script setup lang="ts">
import SaveButton from "./word/SaveButton.vue";
import SaveToggle from "./word/SaveToggle.vue";
import WordHeadline from "./word/WordHeadline.vue";
import SynonymList from "./word/SynonymList.vue";
import LangBadge from "./LangBadge.vue";
import LangFlag from "./LangFlag.vue";
import { History, RefreshCw, SlidersHorizontal, Sparkles, TriangleAlert, Volume2 } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { usePhoneLayout } from "../lib/mobile-dock";
import { haptic } from "../lib/haptics";
import { useLoaderText } from "../lib/use-loader-text";
import { markStep, translateAsked } from "../lib/first-steps";
import { captureEarlyInput, earlyFocused, earlyText } from "../lib/early-input";
import { toast } from "../lib/toast";
import { useMainInput } from "../lib/use-main-input";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { splitLead } from "../lib/card-order";
import { isOwnLanguage, languageName, settings } from "../lib/settings-store";
import { cardOnScreen, cardPieces, looksLikeSentence, showsTranslation } from "../lib/card-reveal";
import { type MonsterMood, pickMood } from "../lib/monster-moods";
import type { AudioAccess, Clarification, ClarificationOption, Dictionary, TranslateAnswer, TranslateResult } from "../lib/types";
import type { BarAction } from "../lib/action-bar";
import { withoutHiddenFields } from "../lib/card-template";
import { useCardTemplate } from "../lib/use-card-template";
import { SOURCE_PART, useCardDetails } from "../lib/use-card-details";
import { etymologyEligible, useWordExplore } from "../lib/use-word-explore";
import type { SaveState } from "../lib/save-button";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExplorePanel from "./WordExplorePanel.vue";
import CardTemplateSheet from "./CardTemplateSheet.vue";
import CardSensesSheet from "./CardSensesSheet.vue";
import ComposerCard from "./ComposerCard.vue";
import NativeMeaningBlock from "./NativeMeaningBlock.vue";
import TranslationPlaceholder from "./TranslationPlaceholder.vue";
import MonsterThinking from "./MonsterThinking.vue";
import LimitNotice from "./LimitNotice.vue";
import TranslateGreeting from "./TranslateGreeting.vue";
import { featureAccess, lockedFeature, showPlansFor } from "../lib/paid-features";
import SpeakButton from "./SpeakButton.vue";
import TranslationBlock from "./TranslationBlock.vue";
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
// Within the tap itself: iOS opens the keyboard only then.
watch(
  translateAsked,
  () => {
    if (mode.value === "translate") composer.value?.el?.focus();
    else void setMode("translate");
  },
  { flush: "sync" },
);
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
// A word on its way, or a shown card being made again: the card holds every place and shows the wait in its header.
const waiting = computed(() => busy.value || retranslating.value);
// What was sent, for the card's shape before the first part of the answer says whether it is a sentence.
const asked = ref("");
// One thing the monster does for the whole of a wait: running, searching or riding.
const mood = ref<MonsterMood>(pickMood(Math.random()));
watch(waiting, (now) => {
  if (now) mood.value = pickMood(Math.random());
});
const sentenceLike = computed(() => card.value?.sentence ?? looksLikeSentence(asked.value));
const etymologyShown = computed(() => {
  if (!waiting.value) return explore.eligible.value;
  if (sentenceLike.value) return false;
  return !card.value || etymologyEligible(card.value.inputType ?? "word");
});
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
const saveState = ref<SaveState>("unsaved");
const savePending = ref(false);

// The translation that answers the word leads the group; the learner's other languages follow it.
const order = computed(() =>
  splitLead(card.value?.translations ?? [], card.value?.sourceLang ?? "", settings.value?.nativeLang, settings.value?.learningLangs),
);
// Only languages with a word yet: a block still being typed has nothing to show in the group. A card being made again
// keeps the shape of the old rows' place, not their words.
const rows = computed(() =>
  retranslating.value
    ? []
    : [...(order.value.lead ? [order.value.lead] : []), ...order.value.rest].filter((item) => item.text.trim() !== ""),
);
const sourceSynonyms = computed(() => card.value?.sourceUsage?.synonyms ?? []);
// Sound before saving rides the signed card; a saved card speaks through its dictionary entry.
function speakable(lang: string): boolean {
  const current = result.value;
  if (busy.value || !current?.audio || !current.audio.langs.includes(lang)) return false;
  return current.savedEntryId != null || !!current.saveToken;
}

function speakSource(lang: string): { lang: string; access: AudioAccess; entryId?: number; saveToken?: string } {
  const current = result.value;
  const access = current?.audio?.access ?? "off";
  if (current?.savedEntryId != null) return { lang, access, entryId: current.savedEntryId };
  return { lang, access, saveToken: current?.saveToken ?? undefined };
}

const saveControls = computed(
  () =>
    !busy.value &&
    !retranslating.value &&
    !!result.value &&
    (result.value.savedEntryId != null || !!result.value.saveToken),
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
  saveState.value = entry.savedEntryId != null ? "saved" : "unsaved";
  if (!sameCard) resultSeq.value += 1;
}

// A clarified card that arrives after the learner moved on to another word must not replace it.
function onReplace(fresh: TranslateResult): void {
  const current = result.value;
  if (busy.value || !current || historyKey(current) !== historyKey(fresh)) return;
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

// Icon-only on a phone, labelled where there is room: the sparkles say "more about this word".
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
    // A row opened meanwhile puts a new copy of the card on screen.
    const shown = result.value;
    if (shown && historyKey(shown) === historyKey(current)) shown.savedEntryId = entryId;
    saveState.value = "saved";
    markHistory(current, entryId);
    toast(t("web.translate.savedToDictionary"));
    haptic("success");
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) staleSave.value = true;
    else errorKey.value = "web.common.error";
    haptic("error");
  } finally {
    savePending.value = false;
  }
}

// A synonym is a word of its own: its card, in the language it was shown in. The box shows the word, so a failed
// search can be retried or edited, as one typed in.
function searchSynonym(word: string, lang: string | undefined): void {
  text.value = word;
  const once = !lang || isOwnLanguage(lang) ? {} : { once: true };
  void answer(word, { ...(lang ? { sourceLang: lang } : {}), ...once });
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

// History holds copies: keep their saved mark in step, or a reopened word shows a stale button.
function markHistory(entry: TranslateResult, entryId: number | null): void {
  updateHistory(entry, (item) => ({ ...item, savedEntryId: entryId }));
}

function updateHistory(entry: TranslateResult, change: (item: TranslateResult) => TranslateResult): void {
  const key = historyKey(entry);
  history.value = history.value.map((item) => (historyKey(item) === key ? change(item) : item));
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
    markStep("translated");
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
    // Off the address bar, or a reload or a shared link would translate the same text again.
    window.history.replaceState(window.history.state, "", window.location.pathname);
    text.value = handed;
    void submit();
  }
});
</script>
