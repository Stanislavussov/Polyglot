<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.learn.back')" />
    <h1 class="page-title">{{ t("web.customs.title") }}</h1>

    <div v-if="phase === 'loading'" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <div v-else-if="phase === 'failed'" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="open">{{ t("web.common.retry") }}</button>
    </div>
    <div v-else-if="phase === 'unavailable'" class="card space-y-4">
      <p class="text-base">{{ t("web.customs.unavailable") }}</p>
      <a class="btn-primary" href="/learn/feed/">{{ t("web.feed.title") }}</a>
    </div>

    <div v-else-if="phase === 'intro'" class="card space-y-5">
      <CustomsBooth face="calm" :open="false" />
      <p class="text-base">{{ t("web.customs.intro") }}</p>
      <CustomsLevels :model-value="level" @update:model-value="pickLevel" />
      <button type="button" class="btn-primary w-full sm:w-auto" @click="start">{{ t("web.feed.start") }}</button>
    </div>

    <div v-else-if="phase === 'playing' && item && game" ref="table" class="card scroll-mt-16 space-y-4 md:scroll-mt-4">
      <div class="flex min-h-11 items-center gap-3">
        <button type="button" class="btn-icon shrink-0" :aria-label="t('web.feed.leave')" :title="t('web.feed.leave')" @click="open"><X class="size-5" aria-hidden="true" /></button>
        <div class="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true"><div class="h-full rounded-full bg-hue-green transition-[width]" :style="{ width: `${(place / game.items.length) * 100}%` }" /></div>
        <p class="shrink-0 text-sm text-ink-muted">{{ t("web.feed.eaten", { fed: place, goal: game.items.length }) }}</p>
      </div>
      <CustomsBooth :face="answered ? (answered.result === 'right' ? 'happy' : 'think') : 'calm'" :open="answered?.result === 'right' && answered.choice === 'pass'" />
      <CustomsPassport ref="passport" :item="item" :lang="language" :checked="answered !== null" @accuse="check" />
      <div role="status">
        <div v-if="answered" class="space-y-1">
          <p class="flex items-center gap-2 text-xl font-semibold"><component :is="answered.result === 'right' ? Check : X" class="size-5 shrink-0" aria-hidden="true" />{{ t(verdict) }}</p>
          <p v-if="truth" class="break-words text-base font-semibold">{{ t("web.customs.correct", { text: truth }) }}</p>
          <p class="text-base">{{ answered.item.note }}</p>
          <p v-if="answered.returns" class="text-sm text-ink-muted">{{ t("web.customs.back") }}</p>
        </div>
      </div>
      <button v-if="answered" ref="nextButton" type="button" class="btn-primary w-full scroll-mb-[calc(var(--dock-h,0px)+1rem)] sm:w-auto" @click="goOn">{{ t("web.snake.next") }}</button>
      <template v-else>
        <button type="button" class="btn-primary w-full sm:w-auto" @click="check('pass')">{{ t("web.customs.pass") }}</button>
        <p class="text-sm text-ink-muted">{{ t("web.customs.ask") }}</p>
      </template>
    </div>

    <div v-else-if="phase === 'done'" class="card space-y-5">
      <div class="flex items-center gap-4">
        <MonsterFigure class="h-24 shrink-0" face="smile" />
        <div class="min-w-0 space-y-1">
          <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.customs.done") }}</h2>
          <p class="text-base">{{ t("web.customs.doneText", { right, total: played.length }) }}</p>
          <p class="text-base text-ink-muted">{{ t(right === played.length ? "web.customs.perfect" : "web.customs.missedNext") }}</p>
        </div>
      </div>
      <CustomsLevels :model-value="level" @update:model-value="pickLevel" />
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-primary max-sm:w-full" @click="again">{{ t("web.snake.again") }}</button>
        <button v-if="unsaved.length > 0" type="button" class="btn-secondary max-sm:w-full" :disabled="savingWord" @click="saveAll">{{ t("web.feed.saveAll") }}</button>
      </div>
      <p role="status" :class="['text-sm', { 'text-danger': allFailed, 'sr-only': !allMessage }]">{{ allMessage }}</p>
      <ul class="divide-y divide-line">
        <li v-for="word in played" :key="word.item.id" class="flex items-start justify-between gap-3 py-3">
          <div class="min-w-0">
            <p class="text-base font-semibold">
              <!-- Only a saved word can be spoken: the sound is made from the dictionary entry. -->
              <GameWord
                :item="gameWord(word.item)"
                :lang="language"
                :audio="word.item.entryId === null ? 'off' : audio"
                :state="saveState(word.item)"
                :pending="savingWord"
                :failed="wordFailed"
                @open="wordFailed = false"
                @change="changeWord(word.item, $event)"
              />
            </p>
            <p v-if="showGameTranslation" class="mt-1 break-words text-sm text-ink-muted">{{ word.item.meaning }}</p>
            <p :lang="language" class="mt-1 break-words text-sm text-ink-muted">{{ word.item.example }}</p>
          </div>
          <p class="flex shrink-0 items-center gap-1.5 pt-0.5 text-sm text-ink-muted">
            <component :is="word.result === 'right' ? Check : X" class="size-4 shrink-0" aria-hidden="true" />{{ t(word.result === "right" ? "web.customs.resultRight" : "web.customs.resultMissed") }}
          </p>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { CustomsChoice, CustomsItem } from "@polyglot/core/word-customs";
import { Check, X } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { settings } from "../lib/settings-store";
import { useCustomsGame } from "../lib/use-customs-game";
import { showGameTranslation } from "../lib/word-game-settings";
import BackLink from "./BackLink.vue";
import CustomsBooth from "./CustomsBooth.vue";
import CustomsLevels from "./CustomsLevels.vue";
import CustomsPassport from "./CustomsPassport.vue";
import GameWord from "./GameWord.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";

const {
  again,
  answer,
  answered,
  audio,
  game,
  item,
  language,
  level,
  next,
  open,
  phase,
  pickLevel,
  place,
  played,
  removeWord,
  restoreWord,
  saveState,
  saveWords,
  savingWord,
  start,
  unsaved,
} = useCustomsGame();

const table = ref<HTMLElement | null>(null);
const passport = ref<InstanceType<typeof CustomsPassport> | null>(null);
const nextButton = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);
const wordFailed = ref(false);
const allFailed = ref(false);
const allSaved = ref(false);

const right = computed(() => played.value.filter(({ result }) => result === "right").length);
const allMessage = computed(() =>
  allFailed.value ? t("web.common.error") : allSaved.value ? t("web.feed.savedAll") : "",
);
const verdict = computed(() => {
  if (!answered.value) return "";
  const { item: checked, choice, result } = answered.value;
  if (result === "right") return checked.forged ? "web.customs.caught" : "web.customs.right";
  if (!checked.forged) return "web.customs.real";
  return choice === "pass" ? "web.customs.slipped" : "web.customs.otherLine";
});
/** What the forged line should have said. */
const truth = computed(() => {
  const forged = answered.value?.item.forged;
  return forged ? answered.value?.item[forged.line] : undefined;
});

const ready = (word: CustomsItem) => ({ entryId: word.entryId, starterId: word.id, lang: language.value });
const gameWord = (word: CustomsItem) => ({
  entryId: word.entryId,
  answer: word.id,
  clue: word.meaning,
  clueLang: settings.value?.nativeLang,
});

async function changeWord(word: CustomsItem, change: "save" | "remove" | "restore"): Promise<void> {
  const run = { save: () => saveWords([ready(word)]), remove: () => removeWord(word), restore: () => restoreWord(word) };
  wordFailed.value = !(await run[change]());
}

async function saveAll(): Promise<void> {
  allFailed.value = !(await saveWords(unsaved.value.map(ready)));
  allSaved.value = !allFailed.value;
}

// "Next" comes up near the button just pressed; the second half of a double tap must not skip the answer.
const ANSWER_GUARD_MS = 350;
let answeredAt = 0;

async function check(choice: CustomsChoice): Promise<void> {
  answer(choice);
  answeredAt = performance.now();
  await nextTick();
  nextButton.value?.focus({ preventScroll: true });
  // A long note can push the button under the dock on a small phone.
  nextButton.value?.scrollIntoView({ block: "nearest" });
}

async function goOn(): Promise<void> {
  if (performance.now() - answeredAt < ANSWER_GUARD_MS) return;
  next();
  if (phase.value === "playing") await toPassport();
}

async function toPassport(): Promise<void> {
  await nextTick();
  passport.value?.focus();
  table.value?.scrollIntoView({ block: "start" });
}

watch(phase, async (now) => {
  if (now === "playing") {
    allSaved.value = false;
    allFailed.value = false;
    await toPassport();
  }
  if (now === "done") {
    await nextTick();
    doneTitle.value?.focus();
  }
});
onMounted(open);
</script>
