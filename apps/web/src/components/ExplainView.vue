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
          />
          <SaveToggle v-if="checked" :state="saveState(item)" :pending="savingWord" @save="changeShown('save')" @remove="changeShown('remove')" @restore="changeShown('restore')" />
          <button v-if="!translated && !guessed" type="button" class="btn-secondary" @click="translate"><Eye class="size-4 shrink-0" aria-hidden="true" />{{ t("web.games.reveal") }}</button>
        </div>
        <p v-if="audioNotice" role="status" class="text-sm text-ink-muted">{{ t(audioNotice) }}</p>
        <p v-if="wordFailed" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
        <p v-if="translated || guessed" ref="meaning" tabindex="-1" class="break-words text-base text-ink-muted outline-none">{{ item.clue }}</p>
      </div>

      <!-- A talk: the learner's text with its mistakes underlined, the monster's answer, then the questions about it. -->
      <div ref="reply" class="scroll-mt-20 space-y-3 md:scroll-mt-6">
        <TalkTranscript v-if="told" :lang="game.languageCode" :lines="[toldLine]" show-mistakes />
        <div class="flex items-start gap-3">
          <MonsterFigure class="size-14 shrink-0" :face="face" />
          <div role="status" class="min-w-0 flex-1 space-y-3 rounded-2xl rounded-tl-md bg-surface-muted px-4 py-3">
            <div class="space-y-1">
              <p class="break-words text-base">{{ speech }}</p>
              <p v-if="!busy && !answer" class="flex flex-wrap items-center gap-x-2 text-base">{{ t("web.explain.answerIn") }} <LangBadge class="!text-base" :code="game.languageCode" /></p>
              <p v-if="answer?.status === 'missed' && answer.tip" class="break-words text-sm text-ink-muted">{{ answer.tip }}</p>
            </div>
            <template v-if="checked">
              <p v-if="!checked.corrected" class="flex items-center gap-2 text-base"><Check class="size-4 shrink-0" aria-hidden="true" />{{ t("web.explain.correct") }}</p>
              <dl class="space-y-3">
                <div v-if="checked.corrected">
                  <dt class="text-sm text-ink-muted">{{ t("web.explain.better") }}</dt>
                  <dd :lang="game.languageCode" class="break-words text-base font-medium">{{ checked.corrected }}</dd>
                  <dd v-if="checked.mistakes.length > 0">
                    <ul class="mt-2 space-y-2 text-sm">
                      <li v-for="(mistake, i) in checked.mistakes" :key="i" class="break-words">
                        <span :lang="game.languageCode"><s>{{ mistake.fragment }}</s> → <b>{{ mistake.correction }}</b></span><br />{{ mistake.explanation }}
                      </li>
                    </ul>
                  </dd>
                </div>
                <div v-if="checked.definition">
                  <dt class="text-sm text-ink-muted">{{ t("web.explain.dictionary") }}</dt>
                  <dd :lang="game.languageCode" class="break-words text-base">{{ checked.definition }}</dd>
                </div>
              </dl>
            </template>
          </div>
        </div>
      </div>

      <div v-if="asking" ref="talk" tabindex="-1" class="scroll-mt-20 space-y-4 outline-none md:scroll-mt-6">
        <MentorTurns v-if="discussion.length > 0 || chat.busy.value" :turns="discussion" :busy="chat.busy.value" />
        <ComposerCard
          id="explain-question"
          v-model="question"
          :placeholder="t('web.explore.questionPlaceholder')"
          :submit-label="t('web.explore.send')"
          :max-length="MAX_MENTOR_QUESTION"
          :busy="chat.busy.value"
          @submit="ask(question)"
        >
          <template #notice><MentorNotice :limit="chat.limit.value" :error-text="chat.errorText.value" /></template>
        </ComposerCard>
      </div>
      <ComposerCard
        v-else-if="!guessed"
        id="explain-input"
        ref="composer"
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

      <div class="flex flex-wrap gap-2">
        <button v-if="guessed" ref="nextButton" type="button" class="btn-primary" @click="goOn(next)">{{ t("web.snake.next") }}</button>
        <button v-else type="button" class="btn-secondary" :disabled="busy" @click="goOn(skip)"><SkipForward class="size-4 shrink-0" aria-hidden="true" />{{ checked ? t("web.snake.next") : t("web.snake.skip") }}</button>
        <button v-if="checked && !asking" type="button" class="btn-secondary" :disabled="chat.busy.value" @click="explainMore"><MessageCircleQuestion class="size-4 shrink-0" aria-hidden="true" />{{ t("web.explain.more") }}<PaidBadge v-if="needsPlan('mentor')" /></button>
        <button v-if="asking && !guessed" type="button" class="btn-secondary" @click="describeAgain"><Pencil class="size-4 shrink-0" aria-hidden="true" />{{ t("web.explain.again") }}</button>
      </div>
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
import { Check, Eye, MessageCircleQuestion, Pencil, SkipForward } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, useTemplateRef } from "vue";
import { t } from "../lib/i18n";
import type { MonsterFace } from "../lib/monster-art";
import { newThread } from "../lib/mentor-threads";
import { featureAccess, needsPlan, showPlansFor, usePaidFeature } from "../lib/paid-features";
import { languageName, settings } from "../lib/settings-store";
import type { HistoryWord } from "../lib/snake-store";
import type { TalkLine } from "../lib/talk-transcript";
import { useExplainGame } from "../lib/use-explain-game";
import { MAX_MENTOR_QUESTION, useMentorChat } from "../lib/use-mentor-chat";
import BackLink from "./BackLink.vue";
import ComposerCard from "./ComposerCard.vue";
import GameLanguage from "./GameLanguage.vue";
import GameWordList from "./GameWordList.vue";
import LangBadge from "./LangBadge.vue";
import LimitNotice from "./LimitNotice.vue";
import MentorNotice from "./MentorNotice.vue";
import MentorTurns from "./MentorTurns.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PaidBadge from "./PaidBadge.vue";
import SpeakButton from "./SpeakButton.vue";
import StepProgress from "./StepProgress.vue";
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
  told,
} = useExplainGame();

const translated = ref(false);
const audioNotice = ref<string | null>(null);
const wordFailed = ref(false);
const heading = useTemplateRef<HTMLElement>("heading");
const meaning = useTemplateRef<HTMLElement>("meaning");
const reply = useTemplateRef<HTMLElement>("reply");
const talk = useTemplateRef<HTMLElement>("talk");
const composer = useTemplateRef<InstanceType<typeof ComposerCard>>("composer");
const nextButton = useTemplateRef<HTMLElement>("nextButton");

const emptyLanguage = computed(() => language.value ?? settings.value?.learningLangs[0]);
const guessedCount = computed(() => played.value.filter((word) => word.result !== "skipped").length);

/** The answer with the language check in it: a text that names the word or is in another language has none. */
const checked = computed(() => (answer.value && "definition" in answer.value ? answer.value : null));

const toldLine = computed<TalkLine>(() => ({
  turnId: 0,
  role: "user",
  text: told.value,
  mistakes: (checked.value?.mistakes ?? []).map((mistake, id) => ({ ...mistake, id, category: "", example: "" })),
}));

// "Why so?" is the mentor's work, with its plan and limits; the talk is kept among its topics, to be gone on with there.
const asking = ref(false);
const question = ref("");
const topicId = ref<string | null>(null);
/** The description and its check open the topic and are on screen already. */
const OPENING_TURNS = 2;
const chat = useMentorChat((feature) => {
  asking.value = false;
  showPlansFor(feature);
});
const { press } = usePaidFeature("mentor", () => featureAccess("mentor"), showPlansFor);
// By its id: an answer that comes after the learner went on to the next word belongs to the word left behind.
const discussion = computed(() =>
  chat.current.value.id === topicId.value ? chat.current.value.turns.slice(OPENING_TURNS) : [],
);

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

async function changeShown(change: "save" | "remove" | "restore"): Promise<void> {
  if (!item.value || !game.value) return;
  wordFailed.value = false;
  await changeWord({ item: item.value, language: game.value.languageCode }, change);
}

/** What the mentor must know to answer, in the words the learner has on screen. */
function openTopic(): void {
  if (!item.value || !game.value || !checked.value) return;
  const { corrected, mistakes, definition } = checked.value;
  const review = [
    speech.value,
    corrected ? `${t("web.explain.better")}: ${corrected}` : t("web.explain.correct"),
    ...mistakes.map((mistake) => `${mistake.fragment} → ${mistake.correction}. ${mistake.explanation}`),
    `${t("web.explain.dictionary")}: ${definition}`,
  ];
  const task = `${t("web.explain.task")} (${languageName(game.value.languageCode)}): ${item.value.answer}`;
  const topic = newThread(item.value.answer);
  topicId.value = topic.id;
  chat.resume({
    ...topic,
    turns: [
      { role: "user", content: `${task}\n\n${told.value}` },
      { role: "assistant", content: review.join("\n") },
    ],
  });
}

function closeTopic(): void {
  asking.value = false;
  question.value = "";
  topicId.value = null;
}

async function ask(asked: string): Promise<void> {
  const topic = topicId.value;
  if (!(await chat.ask(asked)) || topic !== topicId.value) return;
  question.value = "";
  await nextTick();
  talk.value?.scrollIntoView({ block: "start" });
}

function explainMore(): void {
  press(async () => {
    if (topicId.value === null) openTopic();
    asking.value = true;
    const asked = discussion.value.length === 0 ? ask(t("web.explain.more")) : undefined;
    // The talk, not its box: focus there would bring up a phone's keyboard over the answer.
    await nextTick();
    talk.value?.focus();
    await asked;
  });
}

async function describeAgain(): Promise<void> {
  asking.value = false;
  await nextTick();
  composer.value?.el?.focus();
}

// Each pressed button leaves the page, so focus goes to what took its place.
async function translate(): Promise<void> {
  help();
  translated.value = true;
  await nextTick();
  meaning.value?.focus({ preventScroll: true });
}

async function send(): Promise<void> {
  closeTopic();
  await tell();
  await nextTick();
  if (guessed.value) nextButton.value?.focus({ preventScroll: true });
  // On a phone the keyboard covers half the page: without this the answer lands above what is seen.
  if (answer.value) reply.value?.scrollIntoView({ block: "start" });
}

async function goOn(move: () => void): Promise<void> {
  move();
  await showWord();
}

async function showWord(): Promise<void> {
  closeTopic();
  translated.value = false;
  audioNotice.value = null;
  wordFailed.value = false;
  await nextTick();
  heading.value?.focus();
}

async function playInLanguage(code: string): Promise<void> {
  await playIn(code);
  await showWord();
}

onMounted(open);
</script>
