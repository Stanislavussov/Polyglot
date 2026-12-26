<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.lock.title") }}</h1>

    <div v-if="phase === 'loading'" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <div v-else-if="phase === 'failed'" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="retry">{{ t("web.common.retry") }}</button>
    </div>

    <div v-else-if="phase === 'playing' && lock" class="game-type card game space-y-4">
      <div class="flex items-center justify-between gap-x-4">
        <StepProgress :current="index + 1" :total="LOCKS_PER_GAME" />
        <GameLanguage compact :code="language" @pick="playInLanguage" />
      </div>

      <div class="table gap-6">
        <div class="min-w-0 space-y-3">
          <!-- The numbered sentences speak for themselves; on a phone a title over them only pushed the lock down. -->
          <h2 ref="heading" tabindex="-1" class="sr-only">{{ t("web.lock.clues") }}</h2>
          <LangBadge v-if="language === ALL_LANGUAGES" :code="lock.lang" />
          <div v-if="story" class="space-y-1">
            <p :lang="lock.lang" class="break-words text-xl font-semibold">{{ story.intro }}</p>
            <p v-if="ownStory" :lang="into" class="break-words text-sm text-ink-muted">{{ ownStory.intro }}</p>
          </div>
          <ol class="space-y-2">
            <li
              v-for="(clue, i) in lock.clues"
              :key="i"
              ref="clueRows"
              tabindex="-1"
              :class="['flex min-h-14 items-center outline-none focus-visible:ring-2 focus-visible:ring-ring gap-1.5 rounded-2xl py-1.5 pl-3 pr-2', against === i ? 'bg-danger-soft' : 'bg-surface-muted']"
            >
              <span class="w-4 shrink-0 text-base font-semibold" aria-hidden="true">
                <X v-if="against === i" class="-ml-0.5 size-5 text-danger" /><template v-else>{{ i + 1 }}</template>
              </span>
              <!-- The two buttons take their width from the row's gaps, not from the sentence: more lines would push the lock down a phone. -->
              <SpeakButton
                v-if="clue.kind === 'story'"
                :key="lockSentenceId(lock.lang, clue.story, clue.id)"
                :lock-text-id="lockSentenceId(lock.lang, clue.story, clue.id)"
                :lang="lock.lang"
                :text="sayClue(clue, lock.lang)"
                :access="speech(lock.lang)"
                @locked="showPlansFor"
                @notice="unheard = { clue: i, key: $event }"
              />
              <div class="min-w-0 flex-1">
                <ClueText :clue="clue" :lang="lock.lang" :into="into" :translated="isTranslated(i)" />
                <p v-if="unheard?.clue === i" role="status" class="text-sm text-ink-muted">{{ t(unheard.key) }}</p>
              </div>
              <button v-if="!isTranslated(i)" type="button" class="btn-icon" :aria-label="t('web.lock.translate', { n: i + 1 })" :title="t('web.games.reveal')" @click="showTranslation(i)">
                <Languages class="size-4" aria-hidden="true" />
              </button>
            </li>
          </ol>
        </div>

        <div class="min-w-0 space-y-4">
          <WordLock
            v-if="story"
            :key="`words-${index}`"
            :text="story"
            :lang="lock.lang"
            :translation="ownStory"
            :into="into"
            :chosen="lock.dials"
            :open="lock.outcome !== null"
            :shut="against !== null"
            :label="t('web.lock.title')"
            @turn="turn"
            @submit="open"
          />
          <CodeLock v-else :key="`digits-${index}`" :dials="lock.dials" :open="lock.outcome !== null" :shut="against !== null" :label="t('web.lock.title')" @turn="turn" @submit="open" />
          <!-- The height of two lines is held, so the buttons stay where the finger left them. -->
          <div role="status" class="grid min-h-12 place-items-center text-center text-base">
            <p v-if="lock.outcome" class="break-words">
              <b v-if="lock.outcome === 'opened'">{{ t("web.lock.opened") }}{{ " " }}</b>
              <!-- The words of the answer stand chosen on the dials above; a riddle that was solved gets its last line instead. -->
              <template v-if="lock.outcome === 'opened' && story">
                <span :lang="lock.lang">{{ story.ending }}</span>
                <span v-if="ownStory" :lang="into" class="block text-sm text-ink-muted">{{ ownStory.ending }}</span>
              </template>
              <template v-else>{{ t("web.lock.code", { code: sayAnswer(lock.theme, lock.code, lock.lang) }) }}</template>
            </p>
            <p v-else-if="against !== null" class="text-danger">{{ t("web.lock.against", { n: against + 1 }) }}</p>
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            <button v-if="lock.outcome" ref="nextButton" type="button" class="btn-primary flex-1" @click="goOn">{{ t(isLast ? "web.welcome.finish" : "web.lock.next") }}</button>
            <template v-else>
              <button type="button" class="btn-primary flex-1" :disabled="!isSet" @click="open">{{ t("web.lock.open") }}</button>
              <button v-if="story && !ownStory" type="button" class="btn-secondary" @click="translate(WORDS)"><Languages class="size-4 shrink-0" aria-hidden="true" />{{ t("web.lock.words") }}</button>
              <button type="button" class="btn-secondary" @click="giveUp">{{ t("web.lock.show") }}</button>
            </template>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done'">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="happy" />
          <div class="min-w-0 space-y-1">
            <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.snake.done") }}</h2>
            <p class="text-base text-ink-muted">{{ t("web.lock.result", { clean, total: LOCKS_PER_GAME }) }}</p>
          </div>
        </div>
        <div v-if="toRemember.length > 0" class="space-y-2">
          <h3 class="text-xl font-semibold">{{ t("web.lock.remember") }}</h3>
          <ul class="divide-y divide-line">
            <li v-for="({ clue, lang }, i) in toRemember" :key="i" class="py-3"><ClueText :clue="clue" :lang="lang" :into="into" translated /></li>
          </ul>
        </div>
      </template>
      <div v-else class="flex items-center gap-4">
        <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="think" />
        <p class="min-w-0 text-base">{{ t("web.lock.intro") }}</p>
      </div>

      <FeedLanguages :model-value="language" @update:model-value="playIn" />
      <div role="group" aria-labelledby="lock-level" class="space-y-2">
        <p id="lock-level" class="text-base font-medium">{{ t("web.lock.level") }}</p>
        <div class="flex flex-wrap gap-2">
          <ToggleChip v-for="option in LOCK_LEVELS" :key="option" :pressed="level === option" @click="choose(option)">{{ t(`web.lock.level.${option}`) }}</ToggleChip>
        </div>
        <p class="min-h-14 text-base text-ink-muted" aria-live="polite">{{ t(`web.lock.about.${level}`) }}</p>
      </div>
      <div class="page-action">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="begin">{{ t(phase === "done" ? "web.snake.again" : "web.feed.start") }}</button>
      </div>
      <GameNext v-if="phase === 'done'" game="lock" :language="language" />
      <!-- Last, because there may be forty-eight: above the choices they would hide them. -->
      <GamePhrases v-if="phase === 'done'" short game="lock" :titles="WORD_TITLES" :missed="wordsOf(stories.helped)" :right="wordsOf(stories.clean)" :audio="speech(playedLang)" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { planLangIn } from "../lib/path-stage";
import { isLockLang, type LockLang, lockSentenceId } from "@polyglot/core/lock-books";
import type { FeatureState } from "@polyglot/core/paid-features";
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { Languages, X } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from "vue";
import { lockWords, sayAnswer, sayClue, storyText } from "../lib/code-lock/books";
import { LOCK_LEVELS, LOCKS_PER_GAME } from "../lib/code-lock/puzzle";
import { lang as siteLang, t } from "../lib/i18n";
import { ownMonster } from "../lib/own-monster";
import { featureAccess, showPlansFor } from "../lib/paid-features";
import { settings } from "../lib/settings-store";
import { type PlayedStory, useLockGame, WORDS } from "../lib/use-lock-game";
import type { PlayedPhrase } from "../lib/use-game-phrases";
import BackLink from "./BackLink.vue";
import ClueText from "./ClueText.vue";
import CodeLock from "./CodeLock.vue";
import FeedLanguages from "./FeedLanguages.vue";
import GameLanguage from "./GameLanguage.vue";
import GameNext from "./GameNext.vue";
import GamePhrases from "./GamePhrases.vue";
import LangBadge from "./LangBadge.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SpeakButton from "./SpeakButton.vue";
import StepProgress from "./StepProgress.vue";
import ToggleChip from "./ToggleChip.vue";
import WordLock from "./WordLock.vue";

/** What clues are translated into; the site's language stands in for one the game does not speak. */
const into = computed<LockLang>(
  () => [settings.value?.nativeLang ?? "", siteLang.value].find(isLockLang) ?? "en",
);

const {
  against,
  choose,
  clean,
  index,
  isSet,
  language,
  level,
  lock,
  next,
  phase,
  playIn,
  resume,
  retry,
  showCode,
  start,
  stories,
  toRemember,
  translate,
  tryCode,
  turn,
} = useLockGame(
  () => settings.value?.learningLangs ?? [],
  () => into.value,
  planLangIn(window.location.search),
);
onMounted(resume);

const heading = useTemplateRef<HTMLElement>("heading");
const clueRows = useTemplateRef<HTMLElement[]>("clueRows");
const nextButton = useTemplateRef<HTMLElement>("nextButton");
const isLast = computed(() => index.value === LOCKS_PER_GAME - 1);

const story = computed(() => (lock.value ? storyText(lock.value.theme, lock.value.lang) : null));
/** The story in the learner's own language, once they asked for its words. */
const ownStory = computed(() =>
  lock.value?.translated.includes(WORDS) ? storyText(lock.value.theme, into.value) : null,
);

// Someone who studies none of the game's languages plays in English; the server speaks and saves only a studied one.
const studies = (lang: string): boolean => settings.value?.learningLangs.includes(lang) === true;
const speech = (lang: string): FeatureState => (studies(lang) ? featureAccess("pronunciation") : "off");
/** The clue whose sound did not come, and why. */
const unheard = ref<{ clue: number; key: string } | null>(null);

const WORD_TITLES = { missed: "web.lock.wordsHelped", right: "web.lock.wordsClean" };
const wordsOf = (played: readonly PlayedStory[]): PlayedPhrase[] =>
  played.flatMap(({ story, lang }) =>
    lockWords(story, lang, into.value, studies(lang) && settings.value?.nativeLang === into.value && lang !== into.value),
  );

const playedLang = computed(() => [...stories.value.helped, ...stories.value.clean][0]?.lang ?? "");

/** Translations opened after the lock: free to look at, and not all at once, since they would push the lock down. */
const lookedUp = ref<number[]>([]);
const isTranslated = (clue: number): boolean =>
  lock.value?.translated.includes(clue) === true || lookedUp.value.includes(clue);
watch(lock, () => {
  lookedUp.value = [];
  unheard.value = null;
});

// Every press here takes its own button away, so focus goes to what took its place.
async function focusHeading(): Promise<void> {
  await nextTick();
  heading.value?.focus();
}

async function begin(): Promise<void> {
  await start();
  await focusHeading();
}

async function goOn(): Promise<void> {
  next();
  await focusHeading();
}

async function playInLanguage(code: string): Promise<void> {
  await playIn(code);
  await focusHeading();
}

async function showTranslation(clue: number): Promise<void> {
  if (lock.value?.outcome) lookedUp.value = [...lookedUp.value, clue];
  else translate(clue);
  await nextTick();
  clueRows.value?.[clue]?.focus({ preventScroll: true });
}

async function focusNext(): Promise<void> {
  if (!lock.value?.outcome) return;
  await nextTick();
  nextButton.value?.focus({ preventScroll: true });
}

async function open(): Promise<void> {
  tryCode();
  await focusNext();
}

async function giveUp(): Promise<void> {
  showCode();
  await focusNext();
}
</script>

<style scoped>
.game {
  container-type: inline-size;
}
.table {
  display: grid;
}
/* By the room the card has, not by the screen: beside the open menu a tablet's card is a phone's. */
@container (min-width: 36rem) {
  .table {
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    /* A translation opened among the clues must not move the lock beside them. */
    align-items: start;
  }
}
</style>
