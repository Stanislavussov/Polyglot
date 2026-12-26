<template>
  <!-- Before the press is played (capture), so it can already end in a spoken word. -->
  <div class="game-type feed-game card" @pointerup.capture="emit('touch')" @click.capture="emit('touch')">
    <div class="ask min-w-0">
      <h2 data-heading tabindex="-1" class="text-base text-ink-muted outline-none">{{ t("web.feed.intro") }}</h2>
      <p ref="clue" tabindex="-1" class="mt-1 flex flex-wrap items-center gap-x-3 outline-none">
        <span :key="view.index" :class="['min-w-0 break-words font-semibold', clueSize(view.item.clue)]">{{ view.item.clue }}</span>
        <LangBadge :code="view.item.lang" />
      </p>
    </div>
    <div class="stage-slot text-ink max-sm:-mx-2" :data-theme="client.appearance.get().scene">
      <!-- The first word waits for the learner; from the second one the sweets fall. -->
      <FeedStage :view="view" :label="`${t('web.feed.wants')} ${view.item.clue}, ${languageName(view.item.lang)}`" :seconds="seconds" :fullness="fullness" :paused="away" :calm="view.index === 0" :speaking="false" @play="(choice) => emit('play', choice)" />
    </div>
    <!-- The height is held, so the stage stays put while messages change. -->
    <div class="answer flex min-h-[4.25rem] items-center justify-between gap-3">
      <p role="status" class="min-w-0 break-words text-sm font-semibold">{{ feedMessage(client, view, streak) }}</p>
      <button v-if="view.tone === 'missed'" ref="nextButton" type="button" class="btn-primary shrink-0" @click="next">{{ t("web.welcome.next") }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { FeedView } from "../client/feed-game";
import { feedMessage } from "../client/feed-text";
import { client } from "../vue/client";
import { clueSize } from "../vue/game-text";
import { t } from "../vue/i18n";
import { languageName } from "../vue/settings";
import FeedStage from "./FeedStage.vue";
import LangBadge from "./LangBadge.vue";

const props = defineProps<{ view: FeedView; streak: number; seconds: number; fullness: number }>();
const emit = defineEmits<{ touch: []; play: [choice: number | null]; next: [] }>();

const clue = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);

// Nobody watches a game in a hidden tab.
const away = ref(document.hidden);
const onHidden = () => {
  away.value = document.hidden;
};
onMounted(() => document.addEventListener("visibilitychange", onHidden));
onBeforeUnmount(() => document.removeEventListener("visibilitychange", onHidden));

// The button comes up under the finger that has just fed the wrong sweet; the same press must not skip the answer.
const MISS_GUARD_MS = 350;
let missedAt = 0;
watch(
  () => props.view.tone,
  async (tone) => {
    if (tone !== "missed") return;
    missedAt = performance.now();
    await nextTick();
    nextButton.value?.focus({ preventScroll: true });
  },
);

// The pressed button is gone afterwards, so focus goes back to what the monster wants.
async function next(): Promise<void> {
  if (performance.now() - missedAt < MISS_GUARD_MS) return;
  emit("next");
  await nextTick();
  clue.value?.focus({ preventScroll: true });
}
</script>

<style scoped>
/* A finger on the stage never scrolls the page, so the card fills what the screen has left and the stage takes all of it
   that the words do not need. svh, not dvh: no resizing as Safari's bar folds. */
.feed-game {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  height: clamp(20rem, calc(100svh - 10rem), 42rem);
  /* Long words on a small phone: better to scroll by the words than to lose the stage. */
  min-height: min-content;
}
.stage-slot {
  display: grid;
  flex: 1 0 9rem;
}
.stage-slot :deep(.stage) {
  height: 100%;
}
/* The rest of a sheet: its title, the row of steps, the edges. */
:global(.sheet .feed-game) {
  height: clamp(20rem, calc(100svh - var(--sheet-gap) - 13rem), 42rem);
}
@media (min-width: 640px) {
  :global(.sheet .feed-game) {
    height: clamp(20rem, calc(100svh - var(--sheet-gap) - 12rem), 42rem);
  }
}
@media (max-width: 767px) {
  .feed-game {
    padding-block: 0.75rem;
  }
}
/* On its side: the question on the left, the stage on the right. */
@media (max-height: 480px) and (orientation: landscape) {
  .feed-game {
    display: grid;
    grid-template: auto minmax(0, 1fr) / minmax(0, 2fr) minmax(0, 3fr);
    column-gap: 1rem;
    height: max(14rem, calc(100svh - 8.5rem));
  }
  .stage-slot {
    grid-area: 1 / 2 / -1 / 3;
    margin: 0;
  }
  :global(.sheet .feed-game) {
    height: max(11rem, calc(100svh - var(--sheet-gap) - 11.5rem));
    padding-block: 0;
  }
}
</style>
