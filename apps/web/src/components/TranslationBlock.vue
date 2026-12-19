<template>
  <!-- `part="fold"`: the translate card's row — the word and its synonyms, everything else folded under "Show more", so
       notes streaming in grow only the open part. Without it the block is whole, as review shows it. -->
  <div :class="[{ 'stream-in': stream }, part === 'fold' ? '' : 'border-t border-line pt-4']">
    <!-- Sound and copy sit together top right, like Save on the card, beside the language; the word spans the full
         width under them, so a long one never pushes a button onto a line of its own. -->
    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
      <!-- In the card's row the part of speech sits beside the language, on its line: it arrives late, and a line of
           its own (or a wrap under the language) pushed every language below it down. -->
      <div class="flex min-w-0 items-center gap-x-2 self-center">
        <LangBadge :code="translation.lang" />
        <p v-if="part === 'fold' && translation.expressionType" class="word-tag min-w-0 truncate" :title="translation.expressionType">
          {{ translation.expressionType }}
        </p>
      </div>
      <div class="col-start-2 row-start-1 flex items-center gap-2 self-center">
        <slot name="speak" />
        <button type="button" class="btn-icon" :title="copied ? t('web.translate.copied') : t('web.translate.copy')" :aria-label="t('web.translate.copyLabel', { text: translation.text })" @click="copy">
          <Check v-if="copied" class="size-4" aria-hidden="true" />
          <Copy v-else class="size-4" aria-hidden="true" />
        </button>
      </div>
      <div class="col-span-2 mt-1">
        <p v-if="part !== 'fold' && translation.expressionType" class="word-tag">{{ translation.expressionType }}</p>
        <WordHeadline tone="primary" :text="translation.text" :stream="stream" />
      </div>
    </div>

    <template v-if="!part">
      <p v-if="translation.equivalentNote" class="mt-2 text-base text-ink-muted"><StreamText v-if="stream" :text="translation.equivalentNote" /><template v-else>{{ translation.equivalentNote }}</template></p>
      <p v-if="translation.connotationWarning" class="mt-2 flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
        <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <StreamText v-if="stream" :text="translation.connotationWarning" /><template v-else>{{ translation.connotationWarning }}</template>
      </p>
    </template>
    <SynonymList class="mt-3" :synonyms="translation.synonyms" :stream="stream" :pickable="pickable" @pick="emit('pickSynonym', $event, translation.lang)" />
    <template v-if="part === 'fold' && (folded || pending)">
      <!-- The toggle sits above what it opens, so it never moves under the finger: opened above it, the notes pushed it
           down by their whole height. Held while the card streams in, so the notes arriving never push the next language
           down. Spacing inside the folding child: a margin on the box stayed when it folded, then snapped. -->
      <ShowMoreToggle v-model="expanded" :controls="moreId" :disabled="!folded" />
      <Transition name="collapse">
        <div v-if="expanded && folded" :id="moreId" class="collapse-box">
          <div><div class="space-y-3 pt-1">
            <p v-if="translation.equivalentNote" class="text-base text-ink-muted">{{ translation.equivalentNote }}</p>
            <p v-if="translation.connotationWarning" class="flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
              <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ translation.connotationWarning }}
            </p>
            <p v-if="translation.usageNote" class="text-base">{{ translation.usageNote }}</p>
            <div v-if="translation.alternatives.length > 0">
              <h3 class="word-label">{{ t("web.translate.alternatives") }}</h3>
              <ul class="flex flex-wrap gap-2">
                <li v-for="alternative in translation.alternatives" :key="alternative" class="word-chip-quiet">{{ alternative }}</li>
              </ul>
            </div>
            <ExampleList v-if="translation.examples.length > 0" :examples="translation.examples" />
          </div></div>
        </div>
      </Transition>
    </template>
    <template v-if="!part">
      <ExampleList class="mt-3" :examples="translation.examples.slice(0, 1)" :stream="stream" />

      <template v-if="hasMore">
        <ShowMoreToggle v-model="expanded" :controls="moreId" />
        <Transition name="collapse">
          <div v-if="expanded" :id="moreId" class="collapse-box">
            <div><div class="space-y-3 pt-1">
              <p v-if="translation.usageNote" class="text-base">{{ translation.usageNote }}</p>
              <div v-if="translation.alternatives.length > 0">
                <h3 class="word-label">{{ t("web.translate.alternatives") }}</h3>
                <ul class="flex flex-wrap gap-2">
                  <li v-for="alternative in translation.alternatives" :key="alternative" class="word-chip-quiet">
                    {{ alternative }}
                  </li>
                </ul>
              </div>
              <ExampleList v-if="translation.examples.length > 1" :examples="translation.examples.slice(1)" />
            </div></div>
          </div>
        </Transition>
      </template>
    </template>
    <slot />
  </div>
</template>

<script setup lang="ts">
import LangBadge from "./LangBadge.vue";
import SynonymList from "./word/SynonymList.vue";
import WordHeadline from "./word/WordHeadline.vue";
import { Check, Copy, TriangleAlert } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref } from "vue";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";
import { toast } from "../lib/toast";
import type { TranslateTarget } from "../lib/types";
import ExampleList from "./ExampleList.vue";
import ShowMoreToggle from "./ShowMoreToggle.vue";
import StreamText from "./StreamText.vue";

const COPIED_MS = 1800;

/** `stream`: the translate card, typed out as it arrives; `pending`: more of this language is still on its way. */
/** `pickable`: a tap on a synonym asks for that word's own card, in this language. */
const props = defineProps<{ translation: TranslateTarget; idPrefix: string; stream?: boolean; part?: "fold"; pending?: boolean; pickable?: boolean }>();
const emit = defineEmits<{ pickSynonym: [synonym: string, lang: string] }>();

const expanded = ref(false);
const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const moreId = computed(() => `${props.idPrefix}-more-${props.translation.lang}`);
const folded = computed(() => {
  const target = props.translation;
  return Boolean(target.equivalentNote || target.connotationWarning || target.usageNote) || target.alternatives.length > 0 || target.examples.length > 0;
});
const hasMore = computed(
  () => Boolean(props.translation.usageNote) || props.translation.alternatives.length > 0 || props.translation.examples.length > 1,
);

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.translation.text);
  } catch {
    // Blocked clipboard (an insecure page, a denied permission): say so, or the tap looks ignored.
    toast(t("web.translate.copyFailed"));
    return;
  }
  haptic("success");
  copied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copied.value = false;
  }, COPIED_MS);
}

onBeforeUnmount(() => clearTimeout(copiedTimer));
</script>
