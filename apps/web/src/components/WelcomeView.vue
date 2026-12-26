<template>
  <section class="welcome">
    <h1 v-if="!inSheet" :class="step === 'languages' ? 'page-title' : 'sr-only'">{{ t("web.welcome.title") }}</h1>

    <!-- Brought by a friend: one question, then what the friend sent. -->
    <p v-if="inviter" class="mt-4 break-words text-base">{{ t(inviter.word ? "web.friends.wordFrom" : "web.friends.from", { name: inviter.name }) }}</p>
    <div v-else-if="step !== 'done'" :class="['flex min-h-11 items-center gap-2', step === 'languages' && !inSheet && 'mt-2']">
      <button v-if="step !== 'languages'" type="button" class="btn-icon shrink-0" :title="t('web.welcome.back')" :aria-label="t('web.welcome.back')" @click="back">
        <ChevronLeft class="size-5" aria-hidden="true" />
      </button>
      <!-- Beside the two controls of a game the words have no room on a phone; a screen reader still says them. -->
      <StepProgress :class="['min-w-0 flex-1 max-sm:[&>div]:w-20', (playing || step === 'run') && 'max-sm:[&>p]:sr-only']" :current="steps.indexOf(step) + 1" :total="steps.length" />
      <template v-if="playing || step === 'run'">
        <!-- The run has its own beside its pause. -->
        <GameVoiceSwitch v-if="playing" v-model="soundOn" :access="words.audio.value" />
        <button type="button" class="inline-flex min-h-11 shrink-0 items-center px-1 text-sm text-ink-muted underline underline-offset-4 hover:text-ink" @click="skip">{{ t("web.snake.skip") }}</button>
      </template>
    </div>

    <div v-if="starting || !settings" class="card mt-4"><MonsterLoader compact :label="t('web.common.loading')" /></div>
    <!-- One step leaves before the next one comes, so the page never holds two of them. -->
    <Transition v-else name="wizard" mode="out-in" @enter="toHeading">
      <div :key="key" class="mt-4">
        <WelcomeLanguages
          v-if="step === 'languages'"
          :native="native"
          :learning="learning"
          :learnable="learnable"
          :too-many="tooMany"
          :busy="busy"
          :failed="failed"
          @native="pickNative"
          @toggle="toggle"
          @next="saveLanguages"
        />

        <div v-else-if="step === 'level'" class="card">
          <h2 data-heading tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.welcome.level") }}<span class="sr-only"> {{ languageName(levelLang) }}</span></h2>
          <LangBadge v-if="learning.length > 1" class="mt-2" :code="levelLang" aria-hidden="true" />
          <ul class="mt-4 space-y-2">
            <li v-for="answer in LEVEL_ANSWERS" :key="answer.level">
              <button type="button" :class="['choice w-full text-base font-medium', levels[levelLang] === answer.level && 'choice-on']" :aria-pressed="levels[levelLang] === answer.level" @click="pickLevel(answer.level)">
                {{ t(answer.label) }}
              </button>
            </li>
          </ul>
        </div>

        <div v-else-if="playing && dealFailed" role="alert" class="card space-y-4">
          <p class="text-base">{{ t("web.common.error") }}</p>
          <button type="button" class="btn-primary" @click="retryDeal">{{ t("web.common.retry") }}</button>
        </div>
        <div v-else-if="playing && dealing" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
        <WelcomeFeed
          v-else-if="step === 'feed' && words.feedView.value"
          :view="words.feedView.value"
          :streak="words.streak.value"
          :seconds="words.seconds.value"
          :fullness="words.fullness.value"
          @touch="words.wakeVoice"
          @play="words.play"
          @next="words.goOn"
        />
        <WelcomeSnake
          v-else-if="step === 'snake' && words.snakeView.value && words.snake.value"
          :view="words.snakeView.value"
          :lang="snakeItemLang(words.snake.value, words.snakeView.value.item)"
          :status="words.status.value"
          @touch="words.wakeVoice"
          @act="words.act"
        />
        <WelcomeRun v-else-if="step === 'run'" v-model:sound-on="soundOn" :run="run" :languages="learning" :hint-lang="hintLang" />

        <div v-else-if="step === 'done' && failed" role="alert" class="card space-y-4">
          <p class="text-base">{{ t("web.common.error") }}</p>
          <button type="button" class="btn-primary" @click="finish">{{ t("web.common.retry") }}</button>
        </div>
        <WelcomeEnd
          v-else-if="step === 'done' && ending"
          :ending="ending"
          :words="words"
          :phrases="phrases"
          :next="next"
          :in-sheet="inSheet"
          :busy="busy"
          :offer-ended="offerEnded"
          :buy-failed="buyFailed"
          @buy="buy"
          @done="emit('done')"
          @listen="run.listen"
        />
        <div v-else class="card"><MonsterLoader compact :label="t('web.common.loading')" /></div>
      </div>
    </Transition>
  </section>
</template>

<script setup lang="ts">
import { snakeItemLang } from "@polyglot/core/word-snake";
import { ChevronLeft } from "lucide-vue-next";
import { computed, onMounted } from "vue";
import { lang, t } from "../lib/i18n";
import { shownPhrase } from "../lib/phrase-run/shown";
import { languageName, settings } from "../lib/settings-store";
import { useWelcome } from "../lib/use-welcome";
import { LEVEL_ANSWERS } from "../lib/welcome-steps";
import GameVoiceSwitch from "./GameVoiceSwitch.vue";
import LangBadge from "./LangBadge.vue";
import MonsterLoader from "./MonsterLoader.vue";
import StepProgress from "./StepProgress.vue";
import WelcomeEnd from "./WelcomeEnd.vue";
import WelcomeFeed from "./WelcomeFeed.vue";
import WelcomeLanguages from "./WelcomeLanguages.vue";
import WelcomeRun from "./WelcomeRun.vue";
import WelcomeSnake from "./WelcomeSnake.vue";

/** `inSheet`: whoever skipped these steps takes them over the page they are on; the sheet has the title. */
defineProps<{ inSheet?: boolean }>();
const emit = defineEmits<{ done: [] }>();

const {
  back,
  busy,
  buy,
  buyFailed,
  dealFailed,
  dealing,
  ending,
  failed,
  finish,
  inviter,
  learnable,
  learning,
  levelLang,
  levels,
  native,
  next,
  offerEnded,
  pickLevel,
  pickNative,
  retryDeal,
  run,
  saveLanguages,
  skip,
  soundOn,
  start,
  starting,
  step,
  steps,
  toggle,
  tooMany,
  words,
} = useWelcome({
  search: window.location.search,
  deviceLangs: navigator.languages,
  leave: (url) => window.location.assign(url),
});

onMounted(start);

const playing = computed(() => step.value === "feed" || step.value === "snake");

const hintLang = computed(() => native.value ?? lang.value);
const phrases = computed(() => {
  const { missed, right } = run.played.value;
  const shown = (list: typeof right) => list.map((phrase) => shownPhrase(phrase, hintLang.value));
  return { missed: shown(missed), right: shown(right) };
});

/** What the learner sees as one screen: each comes and goes as a whole. */
const key = computed(() => {
  if (step.value === "level") return `level-${levelLang.value}`;
  if (playing.value) return `${step.value}-${dealFailed.value ? "failed" : dealing.value ? "dealing" : "ready"}`;
  if (step.value === "done") return `done-${ending.value ? "ready" : failed.value ? "failed" : "waiting"}`;
  return step.value;
});

// A new step replaces the whole card: moving focus to its question tells a screen reader what changed.
function toHeading(element: Element): void {
  element.querySelector<HTMLElement>("[data-heading]")?.focus({ preventScroll: true });
  element.closest(".welcome")?.scrollIntoView({ block: "start" });
}
</script>

<style scoped>
/* Clear of the fixed 56px header of a phone. */
.welcome {
  scroll-margin-top: 4.5rem;
}
</style>
