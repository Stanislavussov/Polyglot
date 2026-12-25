<template>
  <div class="space-y-4">
    <!-- Above the photo: below it a question is out of sight on a phone held sideways. -->
    <slot />
    <PhotoStage ref="photoStage" :url="photo.url">
      <template v-if="!original">
        <div
          v-for="block in drawn"
          :key="block.key"
          class="absolute grid items-center overflow-hidden rounded-sm"
          :class="block.centred ? 'justify-items-center' : 'justify-items-start'"
          :style="block.box"
        >
          <span class="whitespace-pre font-semibold" :style="block.type">{{ block.text }}</span>
        </div>
      </template>
      <template #tools>
        <button v-if="drawn.length > 0" type="button" class="btn-icon" :aria-label="originalName" :title="originalName" @click="original = !original">
          <component :is="original ? EyeOff : Eye" class="size-4" aria-hidden="true" />
        </button>
      </template>
    </PhotoStage>
    <section v-if="blocks.length > 0" :aria-label="t('web.photo.translation')">
      <ul class="divide-y divide-line">
        <li v-for="(block, index) in blocks" :key="index" class="space-y-1 py-3">
          <p class="break-words text-base">{{ block.translation }}</p>
          <p class="break-words text-sm text-ink-muted" :lang="lang" dir="auto">{{ block.text }}</p>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { Eye, EyeOff } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { t } from "../lib/i18n";
import { boxStyle, fitText, grown, inkOf, LINE_HEIGHT, type Measure } from "../lib/photo-overlay";
import type { PreparedPhoto } from "../lib/photo-prepare";
import type { PhotoBlock } from "../lib/types";
import PhotoStage from "./PhotoStage.vue";

const props = defineProps<{ photo: PreparedPhoto; blocks: readonly PhotoBlock[]; lang: string | undefined }>();

/** How far from the middle of the photo a text may be and still be a centred one. */
const CENTRED = 0.04;

const photoStage = useTemplateRef<InstanceType<typeof PhotoStage>>("photoStage");
const original = ref(false);
const originalName = computed(() => t(original.value ? "web.photo.showTranslation" : "web.photo.showOriginal"));
const width = ref(0);
let measure: Measure = (text) => text.length * 0.6;

const resize = new ResizeObserver(([entry]) => {
  // Zero while the other tab is shown: the layout it had stays right for when this one comes back.
  if (entry && entry.contentRect.width > 0) width.value = entry.contentRect.width;
});
watch(
  () => photoStage.value?.stage,
  (stage) => {
    resize.disconnect();
    if (!stage) return;
    const pen = document.createElement("canvas").getContext("2d");
    if (pen) {
      pen.font = `600 100px ${getComputedStyle(stage).fontFamily}`;
      measure = (text) => pen.measureText(text).width / 100;
    }
    resize.observe(stage);
  },
);
onBeforeUnmount(() => resize.disconnect());

watch(
  () => props.blocks,
  () => {
    original.value = false;
  },
);

/** Paper and ink of each placed block, read from the photo once and not at every change of size. */
const placed = computed(() => {
  const { canvas } = props.photo;
  const pen = canvas.getContext("2d");
  return props.blocks.flatMap((block, key) => {
    if (!block.box || !pen) return [];
    const { x, y, width: w, height: h } = block.box;
    const side = (share: number, whole: number) => Math.max(1, Math.round(share * whole));
    const { data } = pen.getImageData(
      Math.floor(x * canvas.width),
      Math.floor(y * canvas.height),
      side(w, canvas.width),
      side(h, canvas.height),
    );
    return [{ key, text: block.translation, box: grown(block.box, canvas), ...inkOf(data) }];
  });
});

const drawn = computed(() => {
  const { canvas } = props.photo;
  const stage = { width: width.value, height: (width.value * canvas.height) / canvas.width };
  if (stage.width === 0) return [];
  return placed.value.map(({ key, text, box, paper, ink }) => {
    const fit = fitText(text, { width: box.width * stage.width, height: box.height * stage.height }, measure);
    const colour = `rgb(${paper.join(" ")})`;
    return {
      key,
      text: fit.lines.join("\n"),
      centred: fit.turned || (fit.lines.length === 1 && Math.abs(box.x + box.width / 2 - 0.5) < CENTRED),
      // The soft edge melts the patch into a paper that is never quite one colour.
      box: { ...boxStyle(box), backgroundColor: colour, boxShadow: `0 0 3px 1px ${colour}` },
      type: {
        color: `rgb(${ink.join(" ")})`,
        fontSize: `${fit.fontSize}px`,
        lineHeight: LINE_HEIGHT,
        ...(fit.turned ? { writingMode: "vertical-rl" as const } : {}),
      },
    };
  });
});
</script>
