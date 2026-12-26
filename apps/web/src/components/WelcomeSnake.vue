<template>
  <!-- Before the press is played (capture), so it can already end in a spoken word. -->
  <div class="game-type snake-game card" @pointerup.capture="emit('touch')" @click.capture="emit('touch')">
    <div class="ask min-w-0">
      <h2 data-heading tabindex="-1" class="text-base text-ink-muted outline-none">{{ t("web.welcome.spell") }}</h2>
      <p class="mt-1 flex flex-wrap items-center gap-x-3">
        <span class="min-w-0 break-words text-2xl font-semibold">{{ view.item.clue }}</span>
        <LangBadge :code="lang" />
      </p>
      <!-- The height is held, so the board stays put while words and messages change. -->
      <div class="mt-2 flex min-h-14 flex-col justify-center text-center">
        <p v-if="built" :lang="lang" :class="['break-words text-xl font-semibold', WORD_TONE[view.tone]]">{{ built }}</p>
        <p role="status" :class="['text-sm', status.kind === 'intro' ? 'text-ink-muted' : 'font-semibold']">{{ snakeMessage(client.language, status, built) }}</p>
      </div>
      <div class="hint flex justify-center gap-2">
        <button type="button" class="btn-secondary" @click="emit('act', { type: 'hint' })"><Lightbulb class="size-4 shrink-0" aria-hidden="true" />{{ t("web.snake.hint") }}</button>
      </div>
    </div>
    <SnakeBoard class="board-slot" :board="view.board" :chain="view.chain" :hint="view.hint" :tone="view.tone" :lang="lang" @act="(action) => emit('act', action)" />
  </div>
</template>

<script setup lang="ts">
import type { SnakeAction } from "@polyglot/core/word-snake";
import { Lightbulb } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../vue/i18n";
import { type BoardView, builtWord, type SnakeStatus, snakeMessage } from "../client/snake-board";
import { client } from "../vue/client";
import { WORD_TONE } from "../vue/game-text";
import LangBadge from "./LangBadge.vue";
import SnakeBoard from "./SnakeBoard.vue";

const props = defineProps<{ view: BoardView; lang: string; status: SnakeStatus }>();
const emit = defineEmits<{ touch: []; act: [action: SnakeAction] }>();

const built = computed(() => builtWord(props.view));
</script>

<style scoped>
.board-slot {
  margin-top: 1rem;
}
/* A sheet is lower than the page and has a title: 26rem is everything around the board there. */
:global(.sheet .snake-game .board-slot) {
  max-width: clamp(15.25rem, calc(100svh - var(--sheet-gap) - 26rem), 28rem);
}
@media (min-width: 640px) {
  :global(.sheet .snake-game .board-slot) {
    max-width: clamp(15.25rem, calc(100svh - var(--sheet-gap) - 27rem), 28rem);
  }
}
/* On its side: the question on the left, the letters on the right. */
@media (max-height: 480px) and (orientation: landscape) {
  .snake-game {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
    column-gap: 1rem;
    padding: 0.75rem 1rem;
  }
  .board-slot {
    margin-top: 0;
  }
}
</style>
