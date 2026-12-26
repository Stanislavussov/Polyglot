<template>
  <!-- The translator's own card, with every action it has there: what a newcomer tries here is what they get later. -->
  <div class="space-y-4">
    <div class="card">
      <slot />
      <ul class="mt-4 flex flex-wrap gap-2">
        <li v-for="item in words" :key="`${item.lang}:${item.word}`" class="min-w-0">
          <button
            type="button"
            :class="[demo.isShown(item) ? 'btn-primary' : 'btn-secondary', 'max-w-full !whitespace-normal text-left']"
            :aria-pressed="demo.isShown(item)"
            @click="demo.open(item)"
          >
            <LangFlag :code="item.lang" /><span class="min-w-0 [overflow-wrap:anywhere]">{{ item.word }}</span>
          </button>
        </li>
      </ul>
    </div>
    <!-- Phones pad the page under a fixed 56px header: the card stops below it, not under it. -->
    <div ref="cardArea" class="scroll-mt-[4.5rem] space-y-4 md:scroll-mt-4" :aria-live="busy ? 'off' : 'polite'">
      <ExploreNotice v-if="notice" :notice="notice" />
      <TranslateCard
        v-if="card || busy"
        :card="card"
        :seq="seq"
        :busy="busy"
        :stale="demo.stale()"
        :asked="asked"
        :explore="explore"
        :details="demo.details"
        :saving="demo.saving"
        @pick-word="(word, lang) => demo.ask(word, lang)"
        @pick-sense="demo.pickSense"
        @customize="openTemplate"
      />
    </div>
    <CardTemplateSheet :open="templateOpen" :template="demo.template" @close="templateOpen = false" @again="translateWithNewParts" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { createWelcomeDemo } from "../client/welcome-demo";
import type { TranslateResult } from "../lib/types";
import type { DemoWord } from "../lib/welcome-steps";
import { fieldsOf, useScreen } from "../vue/use-screen";
import { useWordExplore } from "../vue/word-explore";
import CardTemplateSheet from "./CardTemplateSheet.vue";
import ExploreNotice from "./ExploreNotice.vue";
import LangFlag from "./LangFlag.vue";
import TranslateCard from "./TranslateCard.vue";

const props = defineProps<{ words: DemoWord[]; prepared: TranslateResult[] }>();

const cardArea = ref<HTMLElement | null>(null);
const templateOpen = ref(false);

const demo = useScreen(createWelcomeDemo, { words: props.words, prepared: props.prepared, onAsked: revealCard });
const { asked, busy, notice, seq } = fieldsOf(demo);
const card = computed(demo.card);
const explore = useWordExplore(demo.subject, { onReplace: demo.replace });

// What was tapped may be far down the card; the answer starts at its top.
function revealCard(): void {
  void nextTick(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cardArea.value?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  });
}

function openTemplate(): void {
  templateOpen.value = true;
  void demo.template.load();
}

function translateWithNewParts(): void {
  templateOpen.value = false;
  demo.again();
}
</script>
