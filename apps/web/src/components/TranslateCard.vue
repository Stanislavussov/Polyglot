<template>
  <!-- One card from the first frame to the last: every block and button has its place before its content lands, so
       the card fills in instead of being swapped and pushed around (task 91). -->
  <article :class="['card space-y-5 transition-opacity duration-300', { 'opacity-60': stale }]" :aria-busy="waiting">
    <header class="space-y-3">
      <div class="flex min-h-9 items-center justify-between gap-2">
        <div class="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
          <LangBadge v-if="card" yielding :code="card.sourceLang" />
          <div v-else class="flex h-9 items-center gap-2" aria-hidden="true">
            <div class="skeleton size-5 rounded-md" />
            <div class="skeleton h-3.5 w-20 rounded-full" />
          </div>
          <!-- Sound sits by the language, on every card: you want to hear the word while reading it. -->
          <SpeakButton
            v-if="card && speakable(card.sourceLang)"
            v-bind="speakSource(card.sourceLang)"
            :text="card.sourceUsage?.headword ?? card.original"
            @locked="showPlansFor"
            @notice="toast(t($event))"
          />
          <button v-else-if="waiting && !sentenceLike" type="button" class="btn-icon" disabled :title="t('web.audio.listen')" :aria-label="t('web.audio.listen')">
            <Volume2 class="size-4" aria-hidden="true" />
          </button>
        </div>
        <div class="flex shrink-0 items-center gap-2 text-sm">
          <template v-if="card && !waiting && saving.available.value">
            <!-- Several dictionaries: Save asks where to; with only one it saves straight away. -->
            <DropdownMenuRoot v-if="saving.state.value === 'unsaved' && saving.dictionaries.value.length > 1">
              <DropdownMenuTrigger as-child :disabled="saving.pending.value">
                <SaveButton />
              </DropdownMenuTrigger>
              <DropdownMenuPortal>
                <DropdownMenuContent align="end" :side-offset="8" :collision-padding="16" class="z-50 min-w-60 menu p-1.5">
                  <DropdownMenuLabel class="px-3 pb-1 pt-2 text-sm text-ink-muted">{{ t("web.translate.saveTo") }}</DropdownMenuLabel>
                  <DropdownMenuItem
                    v-for="dictionary in saving.dictionaries.value"
                    :key="dictionary.id"
                    class="menu-item !text-base"
                    @select="saving.save(dictionary)"
                  >
                    <span class="w-6 text-center text-xl" aria-hidden="true">{{ dictionary.icon ?? "📘" }}</span>
                    <span class="min-w-0 flex-1 truncate">{{ dictionary.name }}</span>
                    <span class="text-sm text-ink-muted">{{ dictionary.count }}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenuPortal>
            </DropdownMenuRoot>
            <SaveToggle v-else :state="saving.state.value" :pending="saving.pending.value" @save="saving.save()" @restore="saving.setSaved(true)" @remove="saving.setSaved(false)" />
          </template>
          <!-- Shown from the start but not pressable: the card being typed out is not checked yet, and Save needs the final one. -->
          <SaveButton v-else-if="waiting && !sentenceLike" disabled />
          <!-- Other meanings first: a wrong meaning is the first thing to fix, and the model already offered the others. -->
          <WordExploreMenu v-if="!busy" :explore="explore" :lead="sensesAction ? [sensesAction] : []" />
          <button v-else type="button" class="btn-icon" disabled :title="explore.menuLabel.value" :aria-label="explore.menuLabel.value">
            <Sparkles class="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <!-- Blocks that glide in carry their gap inside (!mt-0 + pt-3): the header's space-y margin popped in at once.
           A fix to the word itself comes first: it says which word the card is about. It rides the very first part of
           the stream, when only placeholders are on screen, and glides them down rather than pushing. -->
      <Transition name="collapse">
        <div v-if="card?.correction" class="collapse-box !mt-0">
          <div><div class="pt-3">
            <div class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
              <p class="font-semibold">{{ t("web.translate.corrected", { corrected: card.correction.corrected }) }}</p>
              <p class="mt-1">{{ card.correction.explanation || t("web.translate.typoFixed", { word: card.correction.original }) }}</p>
            </div>
          </div></div>
        </div>
      </Transition>
      <!-- The check that flags a card runs last, so this one glides in instead of jumping. -->
      <Transition name="collapse">
        <div v-if="card?.unverified" class="collapse-box !mt-0">
          <div><div class="pt-3">
            <p class="flex items-start gap-2 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
              <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {{ t("web.translate.unverified") }}
            </p>
          </div></div>
        </div>
      </Transition>

      <!-- While a word's card streams, the monster waits in the emoji's place beside the word — the top of the card,
           where the eye starts — and the emoji takes the same place when the card is done, so nothing moves.
           The placeholder folds shut as the word opens in its place: a long word on a phone takes three lines and
           pushed everything under it down at once. -->
      <Transition name="collapse">
        <div v-if="card" class="collapse-box !mt-0">
          <div><div class="pt-3">
            <WordHeadline as="h2" :text="card.sourceUsage?.headword ?? card.original" :emoji="card.emoji" :reserve-icon="waiting && !sentenceLike">
              <template v-if="waiting && !sentenceLike" #icon><MonsterThinking size="sm" :mood="mood" /></template>
            </WordHeadline>
          </div></div>
        </div>
        <div v-else class="collapse-box !mt-0">
          <div><div class="pt-3">
            <div class="flex min-w-0 items-start gap-3">
              <span v-if="!sentenceLike" class="grid min-w-6 shrink-0 place-items-center"><MonsterThinking size="sm" :mood="mood" /></span>
              <div class="flex h-7 flex-1 items-center" aria-hidden="true"><div class="skeleton h-6 w-2/5 max-w-48 rounded-full" /></div>
            </div>
          </div></div>
        </div>
      </Transition>
      <!-- Synonyms belong to the word itself, so they sit under it, outside the translations. They land with the
           translations, so their place is held until then; the placeholder folds shut as they open in its place,
           so long ones that take more rows grow the card smoothly instead of pushing the meaning down at once. -->
      <Transition name="collapse">
        <div v-if="sourceSynonyms.length > 0" class="collapse-box !mt-0">
          <div><SynonymList class="pt-3" :synonyms="sourceSynonyms" stream :pickable="!waiting" @pick="card && emit('pickWord', $event, card.sourceLang)" /></div>
        </div>
        <div v-else-if="waiting && !sentenceLike && rows.length === 0" class="collapse-box !mt-0" aria-hidden="true">
          <div><div class="pt-3">
            <div class="mb-1.5 flex h-[1.375rem] items-center"><div class="skeleton h-3.5 w-20 rounded-full" /></div>
            <div class="flex h-[2.125rem] gap-2">
              <div class="skeleton h-full w-16 rounded-lg" />
              <div class="skeleton h-full w-20 rounded-lg" />
            </div>
          </div></div>
        </div>
      </Transition>
      <!-- What the word means, in full; the note about it and its examples fold under "About this word". -->
      <NativeMeaningBlock
        v-if="!sentenceLike"
        :key="seq"
        :meaning="card?.nativeMeaning ?? null"
        :usage="card?.sourceUsage ?? null"
        stream
        :pending="waiting"
        :lazy="details.stateOf(SOURCE_PART)"
        @load="details.load(SOURCE_PART)"
      />
      <!-- The word's history belongs with its meaning, not under the translations. Its place is held from the first
           frame. -->
      <Transition name="collapse">
        <div v-if="etymologyShown" class="collapse-box !mt-0">
          <div><div class="pt-2"><WordEtymology :explore="explore" :pending="waiting" /></div></div>
        </div>
      </Transition>
    </header>

    <!-- Every translation in one place: the word in each of the learner's languages with its synonyms, the answer
           on top, and its notes and examples folded right under it. Rows glide in as their words land; keyed by
           the word, so a new card replaces the old rows at once (folding them shut while new ones opened
           stretched the card and shrank it back). -->
      <TransitionGroup :key="seq" tag="div" name="collapse" class="divide-y divide-line rounded-2xl bg-surface-muted px-4">
        <div v-for="translation in rows" :key="`${seq}:${translation.lang}`" class="collapse-box">
          <!-- Padding inside the folding child: on the box itself it stayed when the row folded shut, then snapped. -->
          <div><TranslationBlock class="py-4" :translation="translation" part="fold" stream :pending="waiting" :pickable="!waiting" :lazy="details.stateOf(translation.lang)" @load="details.load(translation.lang)" @pick-synonym="(word, lang) => emit('pickWord', word, lang)">
            <template #speak>
              <SpeakButton v-if="speakable(translation.lang)" v-bind="speakSource(translation.lang)" :text="translation.text" @locked="showPlansFor" @notice="toast(t($event))" />
              <button v-else-if="waiting" type="button" class="btn-icon" disabled :title="t('web.audio.listen')" :aria-label="t('web.audio.listen')">
                <Volume2 class="size-4" aria-hidden="true" />
              </button>
            </template>
          </TranslationBlock></div>
        </div>
        <div v-if="rows.length === 0 && waiting" :key="`${seq}:wait`" class="collapse-box">
          <div><TranslationPlaceholder class="py-4" :label="waitText || t('web.translate.loading')" :monster="sentenceLike" :mood="mood" /></div>
        </div>
      </TransitionGroup>

    <WordExplorePanel v-if="!busy" :explore="explore" />
    <!-- Last and quiet: what the card shows is settled once it has been read. A sentence has no parts to choose. -->
    <div v-if="!sentenceLike" class="!mt-2 -mb-2 flex justify-end">
      <button type="button" class="filter-reset -mr-3 gap-2" :disabled="waiting" @click="emit('customize')">
        <SlidersHorizontal class="size-4" aria-hidden="true" />{{ t("web.template.customize") }}
      </button>
    </div>
  <CardSensesSheet
    v-if="card"
    :open="sensesOpen"
    :word="card.sourceUsage?.headword ?? card.original"
    :senses="card.senses"
    :disabled="waiting"
    @pick="onSensePicked"
    @close="sensesOpen = false"
  />
  </article>
</template>

<script setup lang="ts">
import { etymologyEligible } from "../lib/explore-notice";
import { RefreshCw, SlidersHorizontal, Sparkles, TriangleAlert, Volume2 } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed, ref, watch } from "vue";
import type { BarAction } from "../vue/action-bar";
import { splitLead } from "../lib/card-order";
import { looksLikeSentence } from "../lib/card-reveal";
import { t } from "../vue/i18n";
import { type MonsterMood, pickMood } from "../lib/monster-moods";
import { showPlansFor } from "../vue/paid-features";
import { settings } from "../vue/settings";
import { toast } from "../vue/toast";
import type { AudioAccess, TranslateResult } from "../lib/types";
import { type CardDetails, SOURCE_PART } from "../lib/use-card-details";
import type { CardSave } from "../lib/use-card-save";
import { type WordExplore } from "../vue/word-explore";
import CardSensesSheet from "./CardSensesSheet.vue";
import LangBadge from "./LangBadge.vue";
import MonsterThinking from "./MonsterThinking.vue";
import NativeMeaningBlock from "./NativeMeaningBlock.vue";
import SpeakButton from "./SpeakButton.vue";
import TranslationBlock from "./TranslationBlock.vue";
import TranslationPlaceholder from "./TranslationPlaceholder.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordExplorePanel from "./WordExplorePanel.vue";
import SaveButton from "./word/SaveButton.vue";
import SaveToggle from "./word/SaveToggle.vue";
import SynonymList from "./word/SynonymList.vue";
import WordHeadline from "./word/WordHeadline.vue";

const props = defineProps<{
  /** Null while a new word is on its way with nothing to show yet. */
  card: TranslateResult | null;
  /** Bumped per shown card, so each one opens folded. */
  seq: number;
  busy: boolean;
  /** The previous word, held dimmed until the new card has something to show. */
  stale: boolean;
  /** What was sent, for the card's shape before the first part of the answer says whether it is a sentence. */
  asked: string;
  waitText?: string;
  explore: WordExplore;
  details: CardDetails;
  saving: CardSave;
}>();
const emit = defineEmits<{ pickWord: [word: string, lang: string]; pickSense: [anchor: string]; customize: [] }>();

// A word on its way, or a shown card being made again: the card holds every place and shows the wait in its header.
const retranslating = computed(() => props.explore.retranslating.value);
const waiting = computed(() => props.busy || retranslating.value);
// One thing the monster does for the whole of a wait: running, searching or riding.
const mood = ref<MonsterMood>(pickMood(Math.random()));
watch(waiting, (now) => {
  if (now) mood.value = pickMood(Math.random());
});
const sentenceLike = computed(() => props.card?.sentence ?? looksLikeSentence(props.asked));
const etymologyShown = computed(() => {
  if (!waiting.value) return props.explore.eligible.value;
  if (sentenceLike.value) return false;
  return !props.card || etymologyEligible(props.card.inputType ?? "word");
});

const sensesOpen = ref(false);
// First in the card's menu: a wrong meaning is the first thing to fix, and the model already offered the others.
const sensesAction = computed<BarAction | null>(() =>
  (props.card?.senses?.items.length ?? 0) > 1
    ? { key: "senses", label: t("web.translate.otherSenses"), icon: RefreshCw, hue: "green", onSelect: () => (sensesOpen.value = true) }
    : null,
);
function onSensePicked(anchor: string): void {
  sensesOpen.value = false;
  emit("pickSense", anchor);
}

// The translation that answers the word leads the group; the learner's other languages follow it.
const order = computed(() =>
  splitLead(props.card?.translations ?? [], props.card?.sourceLang ?? "", settings.value?.nativeLang, settings.value?.learningLangs),
);
// Only languages with a word yet: a block still being typed has nothing to show in the group. A card being made again
// keeps the shape of the old rows' place, not their words.
const rows = computed(() =>
  retranslating.value
    ? []
    : [...(order.value.lead ? [order.value.lead] : []), ...order.value.rest].filter((item) => item.text.trim() !== ""),
);
const sourceSynonyms = computed(() => props.card?.sourceUsage?.synonyms ?? []);

// Sound before saving rides the signed card; a saved card speaks through its dictionary entry.
function speakable(lang: string): boolean {
  const { card, busy } = props;
  if (busy || !card?.audio?.langs.includes(lang)) return false;
  return card.savedEntryId != null || !!card.saveToken;
}

function speakSource(lang: string): { lang: string; access: AudioAccess; entryId?: number; saveToken?: string } {
  const { card } = props;
  const access = card?.audio?.access ?? "off";
  if (card?.savedEntryId != null) return { lang, access, entryId: card.savedEntryId };
  return { lang, access, saveToken: card?.saveToken ?? undefined };
}
</script>
