<template>
  <!-- One control for every word: a saved story opens at once, a missing one is fetched on first open. It sits with
       what the card says about the word itself, above the other languages. -->
  <CardFold
    v-if="eligible || pending"
    :id="id"
    class="scroll-mt-20 md:scroll-mt-6"
    :label="t('web.dictionary.askEtymology')"
    :disabled="pending"
    :open="etymologyOpen"
    @update:open="onToggle"
  >
    <div class="pt-1">
      <MonsterLoader v-if="busy === 'etymology'" inline :label="t('web.ask.etymologyLoading')" />
      <p v-else-if="etymology" class="whitespace-pre-line rounded-2xl bg-surface-muted px-4 py-3 text-base">{{ etymology }}</p>
      <!-- A limit or a locked feature is said where the tap was, not at the foot of the card. -->
      <ExploreNotice v-else-if="noticeAt === 'etymology'" :notice="notice" />
    </div>
  </CardFold>
</template>

<script setup lang="ts">
import { useId, watch } from "vue";
import { t } from "../lib/i18n";
import { bringIntoView } from "../lib/bring-into-view";
import type { WordExplore } from "../lib/use-word-explore";
import CardFold from "./CardFold.vue";
import ExploreNotice from "./ExploreNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";

/** `pending`: the card is still streaming in; the row holds its place. */
const props = defineProps<{ explore: WordExplore; pending?: boolean }>();
const { busy, etymology, etymologyOpen, eligible, notice, noticeAt, revealed, loadEtymology } = props.explore;
const id = useId();

// A long history opens from its first line: centred, its start sat above the screen.
watch(revealed, (request) => {
  if (request?.what === "etymology") bringIntoView(id, "start");
});

function onToggle(open: boolean): void {
  if (open === etymologyOpen.value) return;
  if (open) void loadEtymology();
  else etymologyOpen.value = false;
}
</script>
