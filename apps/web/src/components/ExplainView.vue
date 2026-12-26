<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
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
        <!-- A shorter bar on a phone, so the count beside it stays on one line next to two buttons. -->
        <StepProgress class="min-w-0 max-sm:[&>div]:w-20" :current="index + 1" :total="game.items.length" />
        <div class="flex shrink-0 items-center gap-1">
          <GameVoiceSwitch v-model="gameVoiceOn" :access="audio" />
          <GameLanguage compact :code="game.languageCode" @pick="playInLanguage" />
        </div>
      </div>

      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 ref="heading" tabindex="-1" :lang="game.languageCode" class="min-w-0 break-words text-2xl font-semibold outline-none">
            {{ item.answer }}
          </h2>
          <SpeakButton
            v-if="audio !== 'off'"
            :key="item.answer"
            :entry-id="item.entryId ?? undefined"
            :starter-id="item.starterId"
            :lang="game.languageCode"
            :text="item.answer"
            :access="audio"
            @notice="audioNotice = $event"
            @click="voice.stop()"
          />
          <SaveToggle v-if="checked" :state="saveState(item)" :pending="savingWord" @save="changeShown('save')" @remove="changeShown('remove')" @restore="changeShown('restore')" />
          <button v-if="!translated && !judged" type="button" class="btn-secondary" @click="translate"><Eye class="size-4 shrink-0" aria-hidden="true" />{{ t("web.games.reveal") }}</button>
        </div>
        <p v-if="audioNotice" role="status" class="text-sm text-ink-muted">{{ t(audioNotice) }}</p>
        <p v-if="wordFailed" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
        <p v-if="translated || judged" ref="meaning" tabindex="-1" class="break-words text-base text-ink-muted outline-none">{{ item.clue }}</p>
      </div>

      <!-- A talk: the learner's text, then the monster's answer with words that help. One of each per word. -->
      <div ref="reply" class="scroll-mt-20 space-y-3 md:scroll-mt-6">
        <TalkTranscript v-if="told" :lang="game.languageCode" :lines="[toldLine]" :show-mistakes="false" />
        <div class="flex items-start gap-3">
          <MonsterFigure class="size-14 shrink-0" :face="face" />
          <div role="status" class="min-w-0 flex-1 space-y-3 rounded-2xl rounded-tl-md bg-surface-muted px-4 py-3">
            <div class="space-y-1">
              <p class="break-words text-base">{{ speech }}</p>
              <p v-if="!busy && !answer" class="flex flex-wrap items-center gap-x-2 text-base">{{ t("web.explain.answerIn") }} <LangBadge class="!text-base" :code="game.languageCode" /></p>
            </div>
            <template v-if="checked">
              <dl class="space-y-3">
                <div v-for="swap in checked.swaps" :key="swap.said">
                  <dt class="break-words text-sm text-ink-muted">{{ aroundSaid[0] }}<span :lang="game.languageCode">{{ swap.said }}</span>{{ aroundSaid[1] }}</dt>
                  <dd>
                    <ul>
                      <SuggestedWord v-bind="suggested(swap.better)" @save="saveSuggested(swap.better)">{{ swap.meaning }}</SuggestedWord>
                    </ul>
                  </dd>
                </div>
                <div v-if="checked.definition">
                  <dt class="text-sm text-ink-muted">{{ t("web.explain.dictionary") }}</dt>
                  <dd :lang="game.languageCode" class="break-words text-base">{{ checked.definition }}</dd>
                </div>
                <div v-if="checked.example">
                  <dt class="text-sm text-ink-muted">{{ t("web.review.front.example") }}</dt>
                  <dd :lang="game.languageCode" class="break-words text-base">{{ checked.example }}</dd>
                </div>
                <div v-if="checked.helpers.length > 0">
                  <dt class="text-sm text-ink-muted">{{ t("web.explain.helpers") }}</dt>
                  <dd>
                    <ul class="mt-1 space-y-2">
                      <SuggestedWord v-for="helper in checked.helpers" :key="helper.text" v-bind="suggested(helper.text)" @save="saveSuggested(helper.text)">
                        {{ helper.meaning }}
                      </SuggestedWord>
                    </ul>
                  </dd>
                </div>
              </dl>
            </template>
          </div>
        </div>
      </div>

      <!-- Capture: a dictated text is submitted only after it was read, too late for iOS to count it as the tap that may start sound. -->
      <ComposerCard
        v-if="!judged"
        id="explain-input"
        :key="index"
        v-model="text"
        :label="t('web.explain.placeholder')"
        :placeholder="game.opener ? `${game.opener}…` : t('web.explain.placeholder')"
        :submit-label="t('web.explain.send')"
        :max-length="MAX_EXPLANATION_LENGTH"
        :busy="busy"
        @submit.capture="voice.unlock()"
        @submit="send"
      >
        <template #notice>
          <LimitNotice v-if="limit" :reset-at="limit.resetAt" />
          <p v-else-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
        </template>
      </ComposerCard>

      <div v-if="judged" class="page-action">
        <button ref="nextButton" type="button" class="btn-primary w-full sm:w-auto" @click="goOn(next)">{{ t("web.snake.next") }}</button>
      </div>
      <button v-else type="button" class="btn-secondary" :disabled="busy" @click="goOn(skip)"><SkipForward class="size-4 shrink-0" aria-hidden="true" />{{ t("web.snake.skip") }}</button>
    </div>

    <div v-else-if="finished && game" class="card space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.snake.done") }}</h2>
        <GameLanguage :code="game.languageCode" @pick="playInLanguage" />
      </div>
      <p class="text-base text-ink-muted">{{ t("web.explain.doneText", { guessed: guessedCount, total: played.length }) }}</p>
      <GameWordList :words="played" :props-of="wordProps" @open="wordFailed = null" @change="changeWord" />
      <div class="page-action">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="deal">{{ t("web.snake.again") }}</button>
      </div>
      <GameNext game="explain" :language="game.languageCode" :missed="missed" />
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
import type { TalkLine } from "../lib/talk-transcript";
import { learnApi } from "../lib/learn-api";
import { planLangIn } from "../lib/path-stage";
import { practiceStep } from "../lib/practice-log";
import { useExplainGame } from "../lib/use-explain-game";
import { useSaves } from "../lib/use-saves";
import { gameVoiceOn } from "../lib/word-game-settings";
import BackLink from "./BackLink.vue";
import ComposerCard from "./ComposerCard.vue";
import GameLanguage from "./GameLanguage.vue";
import GameNext from "./GameNext.vue";
import GameVoiceSwitch from "./GameVoiceSwitch.vue";
import GameWordList from "./GameWordList.vue";
import LangBadge from "./LangBadge.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SpeakButton from "./SpeakButton.vue";
import StepProgress from "./StepProgress.vue";
import SuggestedWord from "./SuggestedWord.vue";
import TalkTranscript from "./TalkTranscript.vue";
import SaveToggle from "./word/SaveToggle.vue";

const {
  answer,
  audio,
  busy,
  deal,
  failed,
  finished,
  game,
  guessedCount,
  help,
  index,
  item,
  judged,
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
  told,
  voice,
} = useExplainGame(planLangIn(window.location.search));

const suggestions = useSaves();
const suggestedKey = (word: string) => `${game.value?.languageCode}:${word.toLowerCase()}`;
function suggested(word: string) {
  const key = suggestedKey(word);
  const { failed: failedKey, limit: used, saved, saving } = suggestions;
  return { word, lang: game.value?.languageCode ?? "", saved: saved.value.has(key), saving: saving.value.has(key), failed: failedKey.value === key, limit: used.value };
}
function saveSuggested(word: string): void {
  const code = game.value?.languageCode;
  if (!code) return;
  void suggestions.save(suggestedKey(word), async () => {
    await learnApi.saveSuggestedWord(word, code);
    practiceStep("explain", "saved");
  });
}

const translated = ref(false);
const audioNotice = ref<string | null>(null);
const wordFailed = ref<string | null>(null);
const keyOf = ({ item: { answer }, language: code }: GameWordRef) => `${code}:${answer}`;
const heading = useTemplateRef<HTMLElement>("heading");
const meaning = useTemplateRef<HTMLElement>("meaning");
const reply = useTemplateRef<HTMLElement>("reply");
const nextButton = useTemplateRef<HTMLElement>("nextButton");

const emptyLanguage = computed(() => language.value ?? settings.value?.learningLangs[0]);

/** The answer with the words that help in it: a text that names the word or is in another language has none. */
const checked = computed(() => (answer.value && "definition" in answer.value ? answer.value : null));

/** The label around the learner's word, which is in another language and needs its own `lang`. */
const aroundSaid = computed(() => t("web.explain.instead", { said: "\n" }).split("\n"));

const toldLine = computed<TalkLine>(() => ({ turnId: 0, role: "user", text: told.value, mistakes: [] }));

const face = computed<MonsterFace>(() => (busy.value ? "think" : answer.value?.status === "guessed" ? "happy" : "smile"));

const speech = computed(() => {
  const said = answer.value;
  if (busy.value) return t("web.explain.thinking");
  switch (said?.status) {
    case "guessed":
      return t("web.explain.guessed", { word: said.guesses[0] ?? item.value?.answer ?? "" });
    case "missed":
      return said.guesses.length > 0
        ? t("web.explain.missed", { guess: said.guesses[0] ?? "" })
        : t("web.explain.noGuess");
    case "named":
      return t("web.explain.named", { word: said.said });
    case "other_language":
      return t("web.explain.otherLanguage", { language: languageName(game.value?.languageCode ?? "") });
    default:
      return t("web.explain.task");
  }
});

const missed = computed(() =>
  played.value.flatMap(({ item: word, result }) =>
    (result === "missed" || result === "skipped") && word.elsewhere && saveState(word) !== "removed" ? [word] : [],
  ),
);

type GameWordRef = Pick<HistoryWord, "item" | "language">;

function wordProps({ item: word, language: lang }: GameWordRef) {
  return {
    item: word,
    lang,
    audio: audio.value,
    state: saveState(word),
    pending: savingWord.value,
    failed: wordFailed.value === keyOf({ item: word, language: lang }),
  };
}

async function changeWord({ item: word, language: code }: GameWordRef, change: "save" | "remove" | "restore") {
  const run = { save: saveWord, remove: removeWord, restore: restoreWord }[change];
  const key = keyOf({ item: word, language: code });
  if (!(await run(word, code))) wordFailed.value = key;
  else if (wordFailed.value === key) wordFailed.value = null;
}

async function changeShown(change: "save" | "remove" | "restore"): Promise<void> {
  if (!item.value || !game.value) return;
  wordFailed.value = null;
  await changeWord({ item: item.value, language: game.value.languageCode }, change);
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
  await nextTick();
  if (judged.value) nextButton.value?.focus({ preventScroll: true });
  // On a phone the keyboard covers half the page: without this the answer lands above what is seen.
  if (answer.value) reply.value?.scrollIntoView({ block: "start" });
}

async function goOn(move: () => void): Promise<void> {
  move();
  await showWord();
}

async function showWord(): Promise<void> {
  translated.value = false;
  audioNotice.value = null;
  wordFailed.value = null;
  await nextTick();
  heading.value?.focus();
}

async function playInLanguage(code: string): Promise<void> {
  await playIn(code);
  await showWord();
}

onMounted(open);
</script>
