<template>
  <IconRow :class="variant === 'chip' && CHIP">
    <template v-if="emoji || reserveIcon" #icon>
      <span :class="HEADLINE_EMOJI[size]" aria-hidden="true">{{ emoji }}</span>
    </template>
    <div :class="['min-w-0', HEADLINE_TEXT[size]]">
      <component :is="as" v-if="!$slots.after" :class="['inline', TONE[tone]]"><StreamText v-if="stream" :text="text" /><template v-else>{{ text }}</template></component>
      <!-- The last word and the speaker form one unbreakable box: a word joiner alone did not keep them
           together in Safari, which wrapped the button under a word that filled the line. -->
      <component :is="as" v-else :class="TONE[tone]" :style="scale === 1 ? undefined : { fontSize: `${scale}em` }"
        >{{ parts.lead }}<span ref="group" :class="['inline-flex max-w-full align-top', GROUP[layout]]"
          ><span ref="tail" :class="['min-w-0', { 'whitespace-nowrap': layout === 'inline' }]">{{ parts.tail }}</span
          ><span :class="['flex shrink-0 -my-1 items-center gap-2', layout === 'wrap' ? 'mt-1' : 'ml-2']"><slot name="after" /></span></span
      ></component>
    </div>
  </IconRow>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { type HeadlineLayout, headlineLayout, splitLastWord } from "../../lib/headline-fit";
import { HEADLINE_EMOJI, HEADLINE_TEXT, type HeadlineSize, TONE, type Tone } from "../../lib/word-card";
import StreamText from "../StreamText.vue";
import IconRow from "./IconRow.vue";

const props = withDefaults(
  defineProps<{
    text: string;
    emoji?: string | null;
    size?: HeadlineSize;
    tone?: Tone;
    as?: string;
    /** Keep the icon column even without an emoji, so a list of headlines lines up. */
    reserveIcon?: boolean;
    /** `chip` sets the word on a soft tile that hugs the text and wraps a sentence inside it. */
    variant?: "plain" | "chip";
    /** Type the text out as it arrives (the translate card). */
    stream?: boolean;
    /** Shrink a long last word to keep the button beside it. Only for a card's single big word:
     *  translations shrunk one by one came out in different sizes, off the type scale. */
    shrink?: boolean;
  }>(),
  { emoji: null, size: "md", tone: "ink", as: "p", reserveIcon: false, variant: "plain", stream: false, shrink: false },
);

const parts = computed(() => splitLastWord(props.text));
const group = ref<HTMLElement | null>(null);
const tail = ref<HTMLElement | null>(null);
const scale = ref(1);
const layout = ref<HeadlineLayout>("inline");

// Text width scales with the font while the button does not, so one measurement at full size
// gives the exact scale that fits the word beside it.
async function fit(): Promise<void> {
  scale.value = 1;
  layout.value = "inline";
  await nextTick();
  const word = tail.value;
  if (!word) return;
  const next = headlineLayout(word.clientWidth, word.scrollWidth, props.shrink);
  scale.value = next.scale;
  layout.value = next.layout;
}

let observer: ResizeObserver | null = null;
let lastWidth = 0;
onMounted(() => {
  if (!group.value) return;
  void fit();
  const box = group.value.parentElement?.parentElement;
  if (!box || typeof ResizeObserver === "undefined") return;
  // Only a width change can change the fit; reacting to height would loop on our own resize.
  observer = new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? 0;
    if (width === lastWidth) return;
    lastWidth = width;
    void fit();
  });
  observer.observe(box);
});
onBeforeUnmount(() => observer?.disconnect());
watch(() => props.text, () => void fit());

// `wrap`: the button drops under a word too long to share its line; the word keeps its size.
const GROUP: Record<HeadlineLayout, string> = { inline: "items-center", wrap: "flex-wrap items-center", broken: "items-end" };
const CHIP = "-mx-2 w-fit max-w-[calc(100%+1rem)] rounded-xl bg-primary-soft px-2 py-1.5";
</script>
