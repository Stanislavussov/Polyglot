<template>
  <!-- The translator's own card, with every action it has there: what a newcomer tries here is what they get later. -->
  <div class="space-y-4">
    <div class="card">
      <slot />
      <ul class="mt-4 flex flex-wrap gap-2">
        <li v-for="item in words" :key="`${item.lang}:${item.word}`" class="min-w-0">
          <button
            type="button"
            :class="[isShown(item) ? 'btn-primary' : 'btn-secondary', 'max-w-full !whitespace-normal text-left']"
            :aria-pressed="isShown(item)"
            @click="open(item)"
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
        :stale="onScreen.stale"
        :asked="asked"
        :explore="explore"
        :details="details"
        :saving="saving"
        @pick-word="(word, lang) => ask(word, lang)"
        @pick-sense="(sense) => shown && ask(shown.original, shown.sourceLang, { sense })"
        @customize="openTemplate"
      />
    </div>
    <CardTemplateSheet :open="templateOpen" :template="template" @close="templateOpen = false" @again="translateWithNewParts" />
  </div>
</template>

<script setup lang="ts">
import { lockedFeature } from "../lib/locked-feature";
import { type ExploreNotice as Notice, exploreNotice } from "../lib/explore-notice";
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import { api } from "../platform/api";
import { cardOnScreen } from "../lib/card-reveal";
import { withoutHiddenFields } from "../lib/card-template";
import { showPlansFor } from "../vue/paid-features";
import { isOwnLanguage } from "../vue/settings";
import type { TranslateAnswer, TranslateResult } from "../lib/types";
import { useCardDetails } from "../lib/use-card-details";
import { useCardSave, wordKey } from "../lib/use-card-save";
import { useCardTemplate } from "../lib/use-card-template";
import { useWordExplore } from "../vue/word-explore";
import { type DemoWord, findDemoCard } from "../lib/welcome-steps";
import CardTemplateSheet from "./CardTemplateSheet.vue";
import ExploreNotice from "./ExploreNotice.vue";
import LangFlag from "./LangFlag.vue";
import TranslateCard from "./TranslateCard.vue";

const props = defineProps<{ words: DemoWord[]; prepared: TranslateResult[] }>();

// Kept as the learner leaves them: coming back to a word finds it saved and its parts loaded.
const cards = ref<TranslateResult[]>([...props.prepared]);
const shown = ref<TranslateResult | null>(null);
const preview = ref<TranslateResult | null>(null);
const seq = ref(0);
const asked = ref("");
const notice = ref<Notice | null>(null);
const cardArea = ref<HTMLElement | null>(null);
const inFlight = ref<AbortController | null>(null);
const busy = computed(() => inFlight.value !== null);

const template = useCardTemplate();
const templateOpen = ref(false);
const onScreen = computed(() => (busy.value ? cardOnScreen(shown.value, preview.value) : { card: shown.value, stale: false }));
const card = computed(() => {
  const current = onScreen.value.card;
  return current && template.fields.value ? withoutHiddenFields(current, template.fields.value) : current;
});

const isShown = (item: DemoWord): boolean =>
  busy.value ? asked.value === item.word : shown.value !== null && findDemoCard([shown.value], item) !== null;

function keep(fresh: TranslateResult): void {
  const known = cards.value.findIndex((item) => wordKey(item) === wordKey(fresh));
  if (known < 0) cards.value.push(fresh);
  else cards.value[known] = fresh;
  // The kept copy, not `fresh`: what is saved on the card on screen is then saved on the one a chip opens again.
  shown.value = cards.value.at(known) ?? fresh;
}

function show(fresh: TranslateResult): void {
  saving.reset(fresh);
  keep(fresh);
  seq.value += 1;
  template.cardShown(true);
}

const explore = useWordExplore(
  () => (card.value && !busy.value ? { kind: "card", card: card.value, key: `demo:${seq.value}` } : null),
  {
    onReplace: (fresh) => {
      if (!busy.value && shown.value && wordKey(shown.value) === wordKey(fresh)) show(fresh);
    },
  },
);
const details = useCardDetails({
  current: () => (busy.value ? null : shown.value),
  cardKey: () => seq.value,
  onLoaded: keep,
  onExpired: again,
});
const saving = useCardSave({ current: () => shown.value, onChanged: () => undefined, onExpired: again });

function open(item: DemoWord): void {
  const ready = findDemoCard(cards.value, item);
  if (!ready) return void ask(item.word, item.lang);
  inFlight.value?.abort();
  inFlight.value = null;
  notice.value = null;
  shown.value = ready;
  seq.value += 1;
  template.cardShown(true);
}

/** A word with no card ready, a synonym or another meaning: the live translator, in the same place. */
async function ask(word: string, sourceLang: string, choice: TranslateAnswer = {}): Promise<void> {
  inFlight.value?.abort();
  const controller = new AbortController();
  inFlight.value = controller;
  asked.value = word;
  preview.value = null;
  notice.value = null;
  // What was tapped may be far down the card; the answer starts at its top.
  void nextTick(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cardArea.value?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  });
  const once = isOwnLanguage(sourceLang) ? {} : { once: true };
  const onPreview = (partial: TranslateResult): void => {
    if (inFlight.value === controller) preview.value = partial;
  };
  try {
    const fresh = await api.translateProgressive(word, { sourceLang, ...once, ...choice }, onPreview, controller.signal);
    if (inFlight.value === controller) show(fresh);
  } catch (error) {
    if (inFlight.value !== controller) return;
    const locked = lockedFeature(error);
    if (locked) showPlansFor(locked);
    else notice.value = exploreNotice(error);
  } finally {
    if (inFlight.value === controller) inFlight.value = null;
  }
}

function again(): void {
  if (shown.value) void ask(shown.value.original, shown.value.sourceLang);
}

function openTemplate(): void {
  templateOpen.value = true;
  void template.load();
}

function translateWithNewParts(): void {
  templateOpen.value = false;
  again();
}

onBeforeUnmount(() => inFlight.value?.abort());

const [first] = props.words;
if (first) open(first);
</script>
