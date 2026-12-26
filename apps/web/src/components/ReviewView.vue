<template>
  <!-- One card to read: a little narrower than the page, so its lines stay easy to follow on a wide screen. -->
  <section class="max-w-4xl">
    <h1 class="page-title">{{ t(learning ? "web.review.learnTitle" : "web.review.title") }}</h1>
    <!-- Kept from the start when one dictionary was asked for, so the card below does not move. -->
    <p v-if="dictionaryId" class="mt-1 min-h-7 break-words text-xl text-ink-muted">
      <template v-if="state.dealt?.dictionary">{{ state.dealt.dictionary.icon ? `${state.dealt.dictionary.icon} ` : "" }}{{ state.dealt.dictionary.name }}</template>
    </p>

    <p v-if="day" class="mt-1 min-h-7 text-xl text-ink-muted first-letter:uppercase">{{ weekdayAndDate(day, lang) }}</p>

    <!-- Only good news interrupts the deck; the visit's tally waits for the end of the round. -->
    <div role="status">
      <p v-if="state.lastStageUp && !stage" class="mt-4 flex items-start gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-base font-semibold text-primary-soft-fg">
        <TrendingUp class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span class="min-w-0 break-words">{{ t("web.review.stageUp", { word: state.lastStageUp.word, stage: t(`web.progress.stage.${state.lastStageUp.stage}`) }) }}</span>
      </p>
    </div>

    <div v-if="state.removed" class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-muted px-4 py-3 text-sm" role="status">
      <span class="min-w-0 text-ink-muted">{{ t("web.dictionary.removed", { word: state.removed.word }) }}</span>
      <button type="button" class="btn-secondary" :disabled="state.busy" @click="review.undo">
        <Undo2 class="size-4" aria-hidden="true" />{{ t("web.dictionary.undo") }}
      </button>
    </div>

    <div v-if="screen === 'failed'" role="alert" class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{{ t("web.common.error") }}</span>
      <button type="button" class="btn-secondary" :disabled="state.busy" @click="review.retry">{{ t("web.common.retry") }}</button>
    </div>
    <div v-else-if="screen === 'loading'" class="card mt-6"><MonsterLoader :label="t('web.common.loading')" /></div>
    <!-- Nothing shown yet and nothing to show: the learner has no words, so the way forward is saving one. -->
    <div v-else-if="screen === 'empty'" class="card mt-6 space-y-4">
      <p class="text-base text-ink-muted">{{ t(learning ? "web.review.learnEmpty" : "web.review.empty") }}</p>
      <a v-if="learning" class="btn-primary" :href="inStage('/learn/pick/', { lang: learning.lang, task: 'words' })">{{ t("web.learn.hub.pick.title") }}</a>
      <a v-else class="btn-primary" href="/translate/">{{ t("web.review.emptyAction") }}</a>
    </div>
    <!-- On the day's plan the end of a deck is a step up the Ascent: one way on, and no figures about how it went. -->
    <div v-else-if="screen === 'stageEnd'" class="card mt-6 space-y-4">
      <h2 ref="ending" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t(stage ? "web.common.done" : "web.review.done") }}</h2>
      <p class="min-h-7 text-base font-semibold" aria-live="polite">
        <template v-if="pathNext?.settled"><span v-if="pathNext.href !== '/path/'" class="block text-sm font-normal text-ink-muted">{{ t("web.rules.next") }}</span>{{ pathNext.title }}</template>
      </p>
      <div class="page-action flex flex-wrap gap-2">
        <button v-if="!stage" type="button" class="btn-secondary" :disabled="state.busy" @click="review.anotherRound">{{ t("web.review.doneMore") }}</button>
        <!-- Held until the last answer is counted: it would lead to one thing and a moment later to another. -->
        <button v-if="pathNext && !pathNext.settled" type="button" class="btn-primary" disabled>{{ t("web.rules.next") }}</button>
        <a v-else class="btn-primary" :href="pathNext?.href ?? '/path/'">{{ pathNext?.label ?? t("web.path.open") }}</a>
      </div>
    </div>
    <div v-else-if="screen === 'done'" class="card mt-6 space-y-4" role="status">
      <p class="text-xl font-semibold">{{ t(day ? "web.common.done" : "web.review.done") }}</p>
      <p v-if="state.session.cards > 0" class="text-base text-ink-muted">{{ t("web.review.session", state.session) }}</p>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-primary" :disabled="state.busy" @click="review.anotherRound">{{ t("web.review.doneMore") }}</button>
        <a v-if="day" class="btn-secondary" href="/path/history/">{{ t("web.path.history.title") }}</a>
        <a v-else class="btn-secondary" :href="dictionaryId ? `/dictionary/?dict=${dictionaryId}` : '/dictionary/'">{{ t("web.review.doneDictionary") }}</a>
      </div>
    </div>

    <article v-else-if="card" ref="cardBox" :key="state.cardSeq" class="card mt-6 scroll-mt-20 space-y-5" aria-live="polite">
      <header class="space-y-3">
        <p v-if="state.picked" class="text-sm font-semibold uppercase tracking-wide text-primary">{{ t("web.review.picked") }}</p>
        <p v-else-if="card.ahead" class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.review.ahead") }}</p>
        <!-- Sound sits by the language, on every card: you want to hear the word while reading it.
             The card's buttons share this row, so the word below has the full width. -->
        <div class="flex items-center gap-2">
          <LangBadge yielding :code="card.detail.sourceLang" />
          <SpeakButton
            v-if="speaks(card, card.detail.sourceLang)"
            :entry-id="card.entryId"
            :lang="card.detail.sourceLang"
            :text="card.front.headword"
            :access="card.audio.access"
            @locked="showPlansFor"
            @notice="review.showNotice"
          />
          <div class="ml-auto flex shrink-0 items-center gap-2">
            <WordExploreMenu :explore="explore" />
            <PopoverRoot :open="state.frontOpen" @update:open="review.setFrontPanel">
              <PopoverTrigger class="btn-icon" :aria-label="t('web.review.frontSettings')" :title="t('web.review.frontSettings')">
                <Settings2 class="size-4" aria-hidden="true" />
              </PopoverTrigger>
              <PopoverPortal>
                <!-- A floating panel, not an inline block: opening it must not push the card down. -->
                <PopoverContent
                  align="end"
                  :side-offset="8"
                  :collision-padding="16"
                  class="z-30 w-80 max-w-[calc(100vw-2rem)] menu p-2 [overflow-wrap:normal]"
                >
                  <p class="px-3 pb-2 pt-2 text-sm font-semibold text-ink-muted">{{ t("web.review.frontSettings") }}</p>
                  <p v-if="!state.frontFields" class="px-3 py-2 text-sm text-ink-muted">{{ t("web.common.loading") }}</p>
                  <MenuCheck
                    v-for="field in FRONT_FIELDS"
                    v-else
                    :key="field"
                    :checked="state.frontFields[field] && frontHas(card, field)"
                    :disabled="!frontHas(card, field)"
                    @change="review.setFrontField(field, $event)"
                  >
                    {{ t(`web.review.front.${field}`) }}
                    <span v-if="!frontHas(card, field)" class="text-sm text-ink-muted">{{ t("web.review.front.missing") }}</span>
                  </MenuCheck>
                </PopoverContent>
              </PopoverPortal>
            </PopoverRoot>
          </div>
        </div>
        <WordHeadline as="h2" size="xl" :text="card.front.headword" :emoji="card.detail.emoji" />
        <SynonymList :synonyms="card.front.synonyms" />
        <p v-if="card.front.hint" class="flex items-start gap-2 text-base italic text-ink-muted"><Lightbulb class="mt-1 size-4 shrink-0" aria-hidden="true" />{{ card.front.hint }}</p>
        <p v-if="card.front.example" class="border-l-2 border-line pl-3 text-base font-medium">{{ card.front.example }}</p>
      </header>

      <p v-if="state.notice" role="status" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t(state.notice) }}</p>

      <template v-if="revealed">
        <!-- Rating sits right under the answer's word: below its synonyms and examples it fell off the screen. On a phone it floats. -->
        <TranslationBlock v-for="(translation, index) in split.answer" :key="translation.lang" :translation="translation">
          <template #speak>
            <SpeakButton
              v-if="speaks(card, translation.lang)"
              :entry-id="card.entryId"
              :lang="translation.lang"
              :text="translation.text"
              :access="card.audio.access"
              @locked="showPlansFor"
              @notice="review.showNotice"
            />
          </template>
          <template v-if="index === 0" #underWord>
            <div ref="gradesAnchor" class="rating-anchor">
              <ReviewRating class="mt-4" :ratings="REVIEW_RATINGS" :busy="state.busy" @rate="review.rateByTap" />
            </div>
          </template>
        </TranslationBlock>

        <!-- A card saved without translations still has to be rated, or the deck would stop on it. -->
        <ReviewRating v-if="split.answer.length === 0" :ratings="REVIEW_RATINGS" :busy="state.busy" @rate="review.rateByTap" />

        <NativeMeaningBlock :meaning="card.detail.nativeMeaning" :usage="card.detail.sourceUsage" />
        <WordEtymology :explore="explore" />

        <TranslationBlock v-for="translation in split.rest" :key="translation.lang" :translation="translation">
          <template #speak>
            <SpeakButton
              v-if="speaks(card, translation.lang)"
              :entry-id="card.entryId"
              :lang="translation.lang"
              :text="translation.text"
              :access="card.audio.access"
              @locked="showPlansFor"
              @notice="review.showNotice"
            />
          </template>
        </TranslationBlock>

        <WordExplorePanel :explore="explore" />
      </template>
      <div v-else class="page-action text-center">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="review.reveal">
          {{ t("web.review.reveal") }}
          <span class="btn-chip" aria-hidden="true"><Eye class="size-4" /></span>
        </button>
      </div>

      <!-- After the answer only: before it the card asks one thing. -->
      <div v-if="revealed" class="border-t border-line pt-4 text-center">
        <button type="button" class="btn-secondary !text-danger" :disabled="state.busy" @click="review.remove">
          <Trash2 class="size-4" aria-hidden="true" />{{ t("web.dictionary.remove") }}
        </button>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import WordHeadline from "./word/WordHeadline.vue";
import SynonymList from "./word/SynonymList.vue";
import LangBadge from "./LangBadge.vue";
import { Eye, Lightbulb, Settings2, Trash2, TrendingUp, Undo2 } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { createReview, FRONT_FIELDS, frontHas, REVIEW_RATINGS, reviewScreen, speaks } from "../client/review";
import { weekdayAndDate } from "../lib/format";
import { lang, t } from "../vue/i18n";
import { inStage, pathStageIn } from "../lib/path-stage";
import { splitAnswer } from "../lib/card-order";
import { client } from "../vue/client";
import { useWordExplore } from "../vue/word-explore";
import { settings } from "../vue/settings";
import { useScreen } from "../vue/use-screen";
import { useStore } from "../vue/use-store";
import MenuCheck from "./MenuCheck.vue";
import MonsterLoader from "./MonsterLoader.vue";
import NativeMeaningBlock from "./NativeMeaningBlock.vue";
import ReviewRating from "./ReviewRating.vue";
import { showPlansFor } from "../vue/paid-features";
import SpeakButton from "./SpeakButton.vue";
import TranslationBlock from "./TranslationBlock.vue";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExplorePanel from "./WordExplorePanel.vue";

const params = new URLSearchParams(window.location.search);
const dictionaryId = Number(params.get("dict")) || undefined;
const entry = Number(params.get("entry"));
const stage = pathStageIn(window.location.search);
/** A day gone by on the Path, gone through again from its history: `?day=2026-12-24&lang=en`. */
const day = /[?&]day=(\d{4}-\d{2}-\d{2})(&|$)/.exec(window.location.search)?.[1];
const dayLang = (day && new URLSearchParams(window.location.search).get("lang")) || undefined;
/** Opened as the learning of the day. */
const learning = stage?.task === "learn" ? stage : null;

const review = useScreen(createReview, {
  dictionary: dictionaryId,
  entry: Number.isInteger(entry) && entry > 0 ? entry : undefined,
  task: stage?.task,
  lang: stage?.lang ?? dayLang,
  day,
});
const state = useStore(review);
const card = computed(() => state.value.dealt?.card ?? null);
const revealed = computed(() => state.value.revealed);
const pathNext = computed(() => client.dayPlace.get().next);
const screen = computed(() => reviewScreen(state.value, { task: stage?.task, onPlan: pathNext.value !== null, ofDay: Boolean(day) }));
const split = computed(() =>
  splitAnswer(card.value?.detail.details ?? [], settings.value?.nativeLang, settings.value?.learningLangs),
);
// Only once the answer shows: the word's history or the mentor would give it away. Each reveal starts clean.
const explore = useWordExplore(() => (card.value && revealed.value ? { kind: "entry", entry: card.value.detail } : null));

watch(
  pathNext,
  (now) => {
    if (stage && now?.settled && now.after === stage.task) review.planWants(now.left);
  },
  { immediate: true },
);

const cardBox = ref<HTMLElement | null>(null);
// An array: it sits inside the v-for over the answers.
const gradesAnchor = ref<HTMLElement[]>([]);
const ending = ref<HTMLElement | null>(null);

watch(
  () => screen.value === "stageEnd" && pathNext.value !== null,
  async (ended) => {
    client.dayPlace.takeOver(ended);
    if (!ended) return;
    await nextTick();
    // The grade pressed last is gone.
    ending.value?.focus({ preventScroll: true });
  },
);

// The last card may have been scrolled down to its answer; the next one is read from its word.
watch(
  () => state.value.cardSeq,
  () => {
    if (cardBox.value && cardBox.value.getBoundingClientRect().top < 0) cardBox.value.scrollIntoView({ block: "start" });
  },
  { flush: "post" },
);

// A long front pushes the answer off the screen or under the phone's floating grades: it must be seen to be graded.
watch(
  revealed,
  (shown) => {
    if (!shown) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gradesAnchor.value[0]?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  },
  { flush: "post" },
);

// Space reveals, 1–4 rate: a keyboard session needs no mouse. Typing in a field or an open panel wins.
function onKey(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || state.value.frontOpen) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest("input, textarea, select, button, a, [contenteditable]")) return;
  if (!card.value || state.value.busy) return;
  if (!revealed.value && (event.key === " " || event.key === "Enter")) {
    event.preventDefault();
    review.reveal();
    return;
  }
  const rating = revealed.value ? REVIEW_RATINGS[Number(event.key) - 1] : undefined;
  if (rating) {
    event.preventDefault();
    void review.rate(rating.value);
  }
}

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  client.dayPlace.takeOver(false);
});

onMounted(() => {
  window.addEventListener("keydown", onKey);
  void review.start();
});
</script>
