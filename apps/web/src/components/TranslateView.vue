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
        :max-length="MAX_TEXT"
        :busy="busy || explore.retranslating.value"
        :cancellable="busy"
        @submit="screen.submit()"
        @cancel="screen.cancel"
      >
        <template #tools="{ voiceBusy }">
          <ModeMenu :model-value="mode" :disabled="busy || voiceBusy" @update:model-value="setMode" @chosen="focusInput()" />
          <PhotoSheet :disabled="busy || voiceBusy" />
        </template>
        <template #notice>
          <LimitNotice v-if="notice?.kind === 'limit'" :reason="notice.reason" :reset-at="notice.resetAt" />
          <div v-else-if="notice?.kind === 'clarification'" class="card space-y-4" role="alert">
            <p class="text-sm">{{ notice.view.message }}</p>
            <LanguageButtons :codes="languageChoices(notice.view)" @pick="answerIn" />
            <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button
                v-for="option in answerOptions(notice.view)"
                :key="option.kind + option.value"
                type="button"
                :class="option.kind === 'typo_correction' ? 'btn-primary' : 'btn-secondary'"
                @click="screen.choose(option)"
              >
                {{ option.kind === "translate_as_written" ? t("web.translate.asWritten") : option.label }}
              </button>
            </div>
          </div>
          <div v-else-if="notice?.kind === 'language'" class="card space-y-4" role="alert">
            <p class="text-sm">
              {{ t(notice.ambiguous ? "web.translate.whichLanguage" : "web.translate.unknownLanguage", { word: notice.text }) }}
            </p>
            <LanguageButtons :codes="notice.languages" @pick="answerIn" />
          </div>
          <div v-else-if="notice?.kind === 'otherLanguage'" role="alert" class="space-y-2 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
            <p>
              <LangFlag :code="notice.lang" />
              {{ t(notice.supported ? "web.translate.addLanguage" : "web.translate.languageUnsupported", { lang: languageName(notice.lang) }) }}
            </p>
            <template v-if="!notice.supported && notice.languages.length > 0">
              <p>{{ t("web.translate.pickOwnLanguage") }}</p>
              <LanguageButtons :codes="notice.languages" @pick="answerIn" />
            </template>
            <!-- The question offers to add the language; "once" means once, with no second question after. -->
            <template v-if="notice.supported">
              <button type="button" class="btn-primary" @click="screen.answer(notice.text, { addLanguage: notice.lang })">
                {{ t("web.translate.addAndTranslate", { lang: languageName(notice.lang) }) }}
              </button>
              <button type="button" class="btn-secondary" @click="screen.answer(notice.text, { sourceLang: notice.lang, once: true })">
                {{ t("web.translate.translateOnce") }}
              </button>
            </template>
          </div>
          <!-- A card from history too old to save: one tap makes it again, fresh and saveable. -->
          <div v-else-if="notice?.kind === 'stale'" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
            <span>{{ t("web.translate.saveExpired") }}</span>
            <button type="button" class="btn-secondary" @click="screen.again">{{ t("web.translate.translateAgain") }}</button>
          </div>
          <p v-else-if="notice" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {{ t(notice.key, notice.params) }}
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
          :seq="seq"
          :busy="busy"
          :stale="screen.stale()"
          :asked="asked"
          :wait-text="screen.loader.get().text"
          :explore="explore"
          :details="screen.details"
          :saving="screen.saving"
          @pick-word="screen.search"
          @pick-sense="screen.pickSense"
          @customize="openTemplate"
        />
        <TranslateGreeting v-else-if="phone" />
      </div>

      <TranslateHistory
        v-if="!phone"
        class="card xl:col-start-2 xl:row-span-2 xl:row-start-1"
        titled
        :items="history.get().items"
        :key-of="wordKey"
        @open="openHistory"
        @forget="history.forget"
        @clear="history.clear"
      />
    </div>

    <CardTemplateSheet :open="templateOpen" :template="screen.template" @close="templateOpen = false" @again="translateWithNewParts" />
    <BottomSheet :open="historyOpen" @close="historyOpen = false">
      <template #title>{{ t("web.translate.recent") }}</template>
      <TranslateHistory :items="history.get().items" :key-of="wordKey" @open="openFromSheet" @forget="history.forget" @clear="history.clear" />
    </BottomSheet>
    </template>
  </section>
</template>

<script setup lang="ts">
import { History } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { answerOptions, createTranslate, languageChoices, MAX_TEXT } from "../client/translate";
import { wordKey } from "../client/card-save";
import { sharedText } from "../lib/pwa";
import type { TranslateResult } from "../lib/types";
import type { ComposerMode } from "../vue/composer-modes";
import { captureEarlyInput, earlyFocused, earlyText } from "../vue/early-input";
import { t } from "../vue/i18n";
import { usePhoneLayout } from "../vue/mobile-dock";
import { featureAccess, showPlansFor } from "../vue/paid-features";
import { languageName } from "../vue/settings";
import { useMainInput } from "../vue/use-main-input";
import { fieldsOf, useScreen } from "../vue/use-screen";
import { useWordExplore } from "../vue/word-explore";
import BottomSheet from "./BottomSheet.vue";
import CardTemplateSheet from "./CardTemplateSheet.vue";
import ComposerCard from "./ComposerCard.vue";
import GrammarCheck from "./GrammarCheck.vue";
import LangFlag from "./LangFlag.vue";
import LanguageButtons from "./LanguageButtons.vue";
import LimitNotice from "./LimitNotice.vue";
import MentorChat from "./MentorChat.vue";
import MentorNewTopic from "./MentorNewTopic.vue";
import ModeMenu from "./ModeMenu.vue";
import PhotoSheet from "./PhotoSheet.vue";
import TranslateCard from "./TranslateCard.vue";
import TranslateGreeting from "./TranslateGreeting.vue";
import TranslateHistory from "./TranslateHistory.vue";
import WordOfDay from "./WordOfDay.vue";

const composer = ref<InstanceType<typeof ComposerCard> | null>(null);
const mentorChat = ref<InstanceType<typeof MentorChat> | null>(null);
const grammarCheck = ref<InstanceType<typeof GrammarCheck> | null>(null);
const cardArea = ref<HTMLElement | null>(null);
const historyOpen = ref(false);
const templateOpen = ref(false);
const phone = usePhoneLayout();
// Every visit opens as a translator: the other modes are one tap away, and a remembered mode surprised learners.
const mode = ref<ComposerMode>("translate");

// Text typed into the loading page's early input carries over, caret and all.
captureEarlyInput();
const screen = useScreen(createTranslate, {
  text: earlyText.value,
  // One move, as the word is sent: the phone brings the card up and lets the keyboard go (it covers the answer, a
  // question back or an error); a computer opens the page at its top, where the box and the card's first line are.
  onSent: () => (phone.value ? revealCard() : scrollToTop()),
  // Focusing the box again would raise the phone's keyboard over whatever came back; a tap on the box brings it.
  onSettled: () => {
    if (!phone.value) focusInput();
  },
});
const { history } = screen;
const { asked, busy, notice, seq, text: typed } = fieldsOf(screen);
const text = computed({ get: () => typed.value, set: screen.setText });
const card = computed(screen.card);
// The key keeps the word's history and the mentor's answers while a row opened on the card brings its text.
const explore = useWordExplore(screen.subject, { onReplace: screen.replace });
const waiting = computed(() => busy.value || explore.retranslating.value);

const { focus: focusInput } = useMainInput(() => {
  const box = { translate: composer, mentor: mentorChat, grammar: grammarCheck }[mode.value];
  return box.value?.el ?? null;
});
const modeEmpty = computed(() => {
  if (mode.value === "mentor") return mentorChat.value?.empty ?? true;
  if (mode.value === "grammar") return grammarCheck.value?.empty ?? true;
  return !card.value && !busy.value;
});

async function setMode(next: ComposerMode): Promise<void> {
  mode.value = next;
  await nextTick();
  focusInput();
}

/** The word the notice asks about, tried in this language. */
function answerIn(sourceLang: string): void {
  if (notice.value && "text" in notice.value) void screen.answer(notice.value.text, { sourceLang });
}

const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

// A new card always opens at its first line, like a fresh answer in a chat app; the phone's text box stays
// unfocused after a history pick, or Android's keyboard would cover the word straight away.
function scrollToTop(): void {
  void nextTick(() => window.scrollTo({ top: 0, behavior: scrollBehavior() }));
}

// On a phone the box fills the screen and the card starts below it: the card comes up once, as the word is sent, with
// every place already held; scrolling again when the translation landed was a second jump under the reader's eyes.
function revealCard(): void {
  composer.value?.el?.blur();
  void nextTick(() => cardArea.value?.scrollIntoView({ block: "start", behavior: scrollBehavior() }));
}

function openHistory(entry: TranslateResult): void {
  screen.open(entry);
  scrollToTop();
  if (!phone.value) focusInput();
}

function openFromSheet(entry: TranslateResult): void {
  historyOpen.value = false;
  openHistory(entry);
}

function openTemplate(): void {
  templateOpen.value = true;
  void screen.template.load();
}

function translateWithNewParts(): void {
  templateOpen.value = false;
  screen.again();
}

onMounted(() => {
  screen.start();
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
    void screen.submit();
  }
});
</script>
