<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.learn.back')" />
    <h1 class="page-title">{{ t("web.explain.title") }}</h1>

    <div v-if="phase === 'loading'" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <div v-else-if="phase === 'failed'" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="deal">{{ t("web.common.retry") }}</button>
    </div>
    <div v-else-if="phase === 'empty'" class="card space-y-4">
      <GameLanguage v-if="emptyLanguage" :code="emptyLanguage" @pick="playInLanguage" />
      <p class="text-base text-ink-muted">{{ t("web.snake.empty") }}</p>
      <a class="btn-primary" href="/translate/">{{ t("web.review.emptyAction") }}</a>
    </div>

    <div v-else-if="item && game" class="card space-y-4">
      <div class="flex items-center justify-between gap-x-4">
        <StepProgress :current="index + 1" :total="game.items.length" />
        <GameLanguage compact :code="game.languageCode" @pick="playInLanguage" />
      </div>

      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 ref="heading" tabindex="-1" :lang="game.languageCode" class="min-w-0 break-words text-2xl font-semibold outline-none">
            <GameWord v-if="guessed" v-bind="wordProps({ item, language: game.languageCode })" @open="wordFailed = false" @change="changeWord({ item, language: game.languageCode }, $event)" />
            <template v-else>{{ item.answer }}</template>
          </h2>
          <SpeakButton
            v-if="audio !== 'off' && !guessed"
            :key="item.answer"
            :entry-id="item.entryId ?? undefined"
            :starter-id="item.starterId"
            :lang="game.languageCode"
            :text="item.answer"
            :access="audio"
            @notice="audioNotice = $event"
          />
          <button v-if="!translated && !guessed" type="button" class="btn-secondary" @click="translate"><Eye class="size-4 shrink-0" aria-hidden="true" />{{ t("web.games.reveal") }}</button>
        </div>
        <p v-if="audioNotice" role="status" class="text-sm text-ink-muted">{{ t(audioNotice) }}</p>
        <p v-if="translated || guessed" ref="meaning" tabindex="-1" class="break-words text-base text-ink-muted outline-none">{{ item.clue }}</p>
      </div>

      <div class="flex items-start gap-3">
        <MonsterFigure class="size-14 shrink-0" :face="face" />
        <div role="status" class="min-w-0 flex-1 space-y-1 rounded-2xl rounded-tl-md bg-surface-muted px-4 py-3">
          <p class="break-words text-base">{{ speech }}</p>
          <p v-if="!busy && answer?.status === 'missed' && answer.tip" class="break-words text-sm text-ink-muted">{{ answer.tip }}</p>
        </div>
      </div>

      <template v-if="guessed">
        <dl class="space-y-3">
          <div v-if="corrected">
            <dt class="text-sm text-ink-muted">{{ t("web.explain.better") }}</dt>
            <dd :lang="game.languageCode" class="break-words text-base">{{ corrected }}</dd>
          </div>
          <div v-if="definition">
            <dt class="text-sm text-ink-muted">{{ t("web.explain.dictionary") }}</dt>
            <dd :lang="game.languageCode" class="break-words text-base">{{ definition }}</dd>
          </div>
        </dl>
        <button ref="nextButton" type="button" class="btn-primary w-full sm:w-auto" @click="goOn(next)">{{ t("web.snake.next") }}</button>
      </template>

      <template v-else>
        <ComposerCard
          id="explain-input"
          :key="index"
          v-model="text"
          :label="t('web.explain.placeholder')"
          :placeholder="game.opener ? `${game.opener}…` : t('web.explain.placeholder')"
          :submit-label="t('web.explain.send')"
          :max-length="MAX_EXPLANATION_LENGTH"
          :busy="busy"
          @submit="send"
        >
          <template #notice>
            <LimitNotice v-if="limit" :reset-at="limit.resetAt" />
            <p v-else-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
          </template>
        </ComposerCard>
        <button type="button" class="btn-secondary" :disabled="busy" @click="goOn(skip)"><SkipForward class="size-4 shrink-0" aria-hidden="true" />{{ t("web.snake.skip") }}</button>
      </template>
    </div>

    <div v-else-if="finished && game" class="card space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.snake.done") }}</h2>
        <GameLanguage :code="game.languageCode" @pick="playInLanguage" />
      </div>
      <p class="text-base text-ink-muted">{{ t("web.explain.doneText", { guessed: guessedCount, total: played.length }) }}</p>
      <GameWordList :words="played" :props-of="wordProps" @open="wordFailed = false" @change="changeWord" />
      <button type="button" class="btn-primary w-full sm:w-auto" @click="deal">{{ t("web.snake.again") }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { MAX_EXPLANATION_LENGTH } from "@polyglot/core/word-explain";
import { Eye, SkipForward } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, useTemplateRef } from "vue";
import { t } from "../lib/i18n";
import type { MonsterFace } from "../lib/monster-art";
import { languageName, settings } from "../lib/settings-store";
import type { HistoryWord } from "../lib/snake-store";
import { useExplainGame } from "../lib/use-explain-game";
import BackLink from "./BackLink.vue";
import ComposerCard from "./ComposerCard.vue";
import GameLanguage from "./GameLanguage.vue";
import GameWord from "./GameWord.vue";
import GameWordList from "./GameWordList.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SpeakButton from "./SpeakButton.vue";
import StepProgress from "./StepProgress.vue";

const {
  answer,
  audio,
  busy,
  deal,
  failed,
  finished,
  game,
  guessed,
  help,
  index,
  item,
  language,
  limit,
  next,
  open,
  phase,
  playIn,
  played,
  removeWord,
  restoreWord,
  saveState,
  saveWord,
  savingWord,
  skip,
  tell,
  text,
} = useExplainGame();

const translated = ref(false);
const audioNotice = ref<string | null>(null);
const wordFailed = ref(false);
const heading = useTemplateRef<HTMLElement>("heading");
const meaning = useTemplateRef<HTMLElement>("meaning");
const nextButton = useTemplateRef<HTMLElement>("nextButton");

const emptyLanguage = computed(() => language.value ?? settings.value?.learningLangs[0]);
const guessedCount = computed(() => played.value.filter((word) => word.result !== "skipped").length);

const heard = computed(() => (answer.value && "definition" in answer.value ? answer.value : null));
const corrected = computed(() => heard.value?.corrected);
const definition = computed(() => heard.value?.definition);

const face = computed<MonsterFace>(() => (busy.value ? "think" : guessed.value ? "happy" : "smile"));

const speech = computed(() => {
  const said = answer.value;
  if (busy.value) return t("web.explain.thinking");
  switch (said?.status) {
    case "guessed":
      return t("web.explain.guessed", { word: said.guesses[0] ?? item.value?.answer ?? "" });
    case "missed":
      return said.guesses.length > 0
        ? t("web.explain.missed", { guesses: said.guesses.join(", ") })
        : t("web.explain.noGuess");
    case "named":
      return t("web.explain.named", { word: said.said });
    case "other_language":
      return t("web.explain.otherLanguage", { language: languageName(game.value?.languageCode ?? "") });
    default:
      return t("web.explain.task");
  }
});

type GameWordRef = Pick<HistoryWord, "item" | "language">;

function wordProps({ item: word, language: lang }: GameWordRef) {
  return {
    item: word,
    lang,
    audio: audio.value,
    state: saveState(word),
    pending: savingWord.value,
    failed: wordFailed.value,
  };
}

async function changeWord({ item: word, language: code }: GameWordRef, change: "save" | "remove" | "restore") {
  const run = { save: saveWord, remove: removeWord, restore: restoreWord }[change];
  wordFailed.value = !(await run(word, code));
}

// Each pressed button leaves the page, so focus goes to what took its place.
async function translate(): Promise<void> {
  help();
  translated.value = true;
  await nextTick();
  meaning.value?.focus({ preventScroll: true });
}

async function send(): Promise<void> {
  await tell();
  if (!guessed.value) return;
  await nextTick();
  nextButton.value?.focus();
}

async function goOn(move: () => void): Promise<void> {
  move();
  await showWord();
}

async function showWord(): Promise<void> {
  translated.value = false;
  audioNotice.value = null;
  await nextTick();
  heading.value?.focus();
}

async function playInLanguage(code: string): Promise<void> {
  await playIn(code);
  await showWord();
}

onMounted(open);
</script>
