<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.learn.hub.memes.title") }}</h1>

    <div v-if="settings && !english" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>
    <div v-else-if="failed" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="deal">{{ t("web.common.retry") }}</button>
    </div>

    <article v-else-if="meme" class="card space-y-5">
      <StepProgress :current="index + 1" :total="round.length" />
      <!-- On a wide or a low screen the question stands beside the meme, or the answers would be under the fold. -->
      <div class="meme-grid">
        <MemePicture :key="meme.id" :meme="meme" />
        <div class="min-w-0 space-y-4">
          <h2 :id="questionId" ref="heading" tabindex="-1" class="scroll-mt-20 text-xl font-semibold outline-none [overflow-wrap:anywhere]">{{ t("web.memes.question", { phrase: meme.marked }) }}</h2>
          <div class="grid gap-3" role="group" :aria-labelledby="questionId">
            <button
              v-for="answer in answers"
              :key="answer.text"
              type="button"
              :lang="texts?.lang"
              :class="['choice w-full !text-base', { 'choice-on': given && answer.right, 'cursor-default': given }]"
              :aria-disabled="given ? true : undefined"
              @click="choose(answer)"
            >
              <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ answer.text }}</span>
              <Check v-if="given && answer.right" class="size-5 shrink-0" aria-hidden="true" />
              <span v-else-if="given === answer" class="shrink-0 text-sm text-ink-muted" :lang="lang">{{ t("web.rules.answer") }}</span>
            </button>
          </div>

          <div v-if="given" class="page-action">
            <button ref="nextButton" type="button" class="btn-primary max-sm:w-full" :aria-describedby="whyId" @click="next">{{ t("web.rules.next") }}</button>
          </div>
          <div v-if="given && texts" ref="feedback" class="space-y-3 rounded-2xl bg-surface-muted px-4 py-3 scroll-mb-4 max-md:scroll-mb-[calc(var(--dock-h,0px)+6rem)]">
            <div :id="whyId" class="space-y-1">
              <p class="flex items-center gap-2 text-xl font-semibold">
                <component :is="given.right ? Check : Lightbulb" class="size-5 shrink-0 text-primary" aria-hidden="true" />{{ t(given.right ? "web.rules.right" : "web.rules.other") }}
              </p>
              <p :lang="texts.lang" class="text-base [overflow-wrap:anywhere]">{{ texts.why }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p lang="en" class="min-w-0 text-base font-semibold [overflow-wrap:anywhere]">{{ meme.phrase }}</p>
              <SpeakButton :meme-id="meme.id" lang="en" :text="meme.phrase" :access="featureAccess('pronunciation')" @locked="showPlansFor" @notice="toast(t($event))" />
              <GameSave v-if="savable(meme)" :key="meme.id" :word="meme.phrase" :state="stateOf(meme.id)" @save="save(meme.id)" />
            </div>
            <LimitNotice v-if="saveFailed === meme.id && limit" :reset-at="limit.resetAt" />
            <p v-else-if="saveFailed === meme.id" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
          </div>
        </div>
      </div>
    </article>

    <div v-else-if="round.length > 0" class="card space-y-5">
      <div class="flex items-center gap-4">
        <MonsterFigure class="h-20 shrink-0" face="happy" />
        <div class="min-w-0 space-y-1">
          <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.memes.done") }}</h2>
          <p class="text-base text-ink-muted">{{ t("web.memes.comesBack") }}</p>
        </div>
      </div>
      <div class="page-action">
        <button type="button" class="btn-primary max-sm:w-full" @click="deal">{{ t("web.memes.again") }}</button>
      </div>
      <div class="space-y-2">
        <h3 class="text-xl font-semibold">{{ t("web.memes.phrases") }}</h3>
        <GamePhraseList :phrases="round.map(shown)" :saved="saved" :failed="saveFailed" @save="save">
          <template #listen="{ phrase }">
            <SpeakButton :meme-id="phrase.id" lang="en" :text="phrase.text" :access="featureAccess('pronunciation')" @locked="showPlansFor" @notice="toast(t($event))" />
          </template>
        </GamePhraseList>
      </div>
    </div>

    <div v-else class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
  </section>
</template>

<script setup lang="ts">
import { type Meme, memeTexts } from "@polyglot/core/memes";
import { Check, Lightbulb } from "lucide-vue-next";
import { computed, nextTick, ref, shallowRef, useId, watch } from "vue";
import { lang, t } from "../lib/i18n";
import { dayOf, remember } from "../lib/kids-memory";
import { loadPart } from "../lib/load-part";
import { answersFor, dealMemes, loadKnownMemes, type MemeAnswer, saveKnownMemes } from "../lib/memes";
import { featureAccess, showPlansFor } from "../lib/paid-features";
import { practiceStep } from "../lib/practice-log";
import type { SaveState } from "../lib/save-button";
import { settings } from "../lib/settings-store";
import { toast } from "../lib/toast";
import { type PlayedPhrase, useGamePhrases } from "../lib/use-game-phrases";
import BackLink from "./BackLink.vue";
import GamePhraseList from "./GamePhraseList.vue";
import GameSave from "./GameSave.vue";
import LimitNotice from "./LimitNotice.vue";
import MemePicture from "./MemePicture.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SpeakButton from "./SpeakButton.vue";
import StepProgress from "./StepProgress.vue";

const questionId = useId();
const whyId = useId();
const heading = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);
const feedback = ref<HTMLElement | null>(null);

const english = computed(() => settings.value?.learningLangs.includes("en") ?? false);
const nativeLang = computed(() => settings.value?.nativeLang ?? lang.value);

const all = shallowRef<readonly Meme[]>([]);
const round = shallowRef<readonly Meme[]>([]);
const index = ref(0);
const failed = ref(false);
const given = shallowRef<MemeAnswer | null>(null);
const meme = computed(() => round.value[index.value]);
const texts = computed(() => meme.value && memeTexts(meme.value, nativeLang.value));
// Mixed anew for each meme only: the answers must not move once they are read.
const answers = shallowRef<readonly MemeAnswer[]>([]);

const { failed: saveFailed, limit, lookUp, save, saved } = useGamePhrases("memes");
const stateOf = (id: string): SaveState => (saved.value.has(id) ? "saved" : "unsaved");
/** An explanation in English is no translation: a card needs the learner's own language. */
const savable = ({ texts: told }: Meme): boolean => nativeLang.value !== "en" && Boolean(told[nativeLang.value]);
const shown = (one: Meme): PlayedPhrase => {
  const { lang: told, meaning } = memeTexts(one, nativeLang.value);
  return { id: one.id, text: one.phrase, meaning: { lang: told, text: meaning }, savable: savable(one) };
};

/** "Next" stands near the answers, and the next meme takes the place of this one: a double tap must not do both. */
const DOUBLE_TAP_MS = 350;
let changedAt = 0;
const tooSoon = (): boolean => performance.now() - changedAt < DOUBLE_TAP_MS;

function show(at: number): void {
  index.value = at;
  given.value = null;
  answers.value = meme.value ? answersFor(meme.value, all.value, nativeLang.value, Math.random) : [];
  changedAt = performance.now();
}

async function deal(): Promise<void> {
  failed.value = false;
  try {
    all.value = (await loadPart("memes", () => import("@polyglot/core/memes.json"))).default as unknown as readonly Meme[];
  } catch {
    failed.value = true;
    return;
  }
  const again = round.value.length > 0;
  round.value = dealMemes(all.value, loadKnownMemes(), dayOf(new Date()), settings.value?.levels?.en ?? "B1", Math.random);
  show(0);
  void lookUp(round.value.map(({ id }) => id));
  if (again) await toTop();
}

async function choose(answer: MemeAnswer): Promise<void> {
  const current = meme.value;
  // The second tap of a double one lands on the answer again and takes the focus with it.
  if (given.value) nextButton.value?.focus({ preventScroll: true });
  if (given.value || !current || tooSoon()) return;
  if (index.value === 0) practiceStep("memes", "started");
  given.value = answer;
  changedAt = performance.now();
  // At once, not at the end of the round: whoever leaves after three memes has still seen three.
  saveKnownMemes(remember(loadKnownMemes(), new Map([[current.id, answer.right]]), dayOf(new Date())));
  await nextTick();
  nextButton.value?.focus({ preventScroll: true });
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  feedback.value?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
}

async function next(): Promise<void> {
  // Safari takes the focus from a button that is clicked.
  if (tooSoon()) return nextButton.value?.focus({ preventScroll: true });
  show(index.value + 1);
  if (!meme.value) practiceStep("memes", "finished");
  await toTop();
}

async function toTop(): Promise<void> {
  await nextTick();
  heading.value?.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

// The learner's languages come with the account: a round dealt before would be explained in the wrong one.
watch(
  english,
  (learns) => {
    if (learns && round.value.length === 0) void deal();
  },
  { immediate: true },
);
</script>

<style scoped>
.meme-grid {
  display: grid;
  gap: 1.25rem;
  align-items: start;
}
@media (min-width: 1024px), (orientation: landscape) and (min-width: 640px) {
  .meme-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}
</style>
