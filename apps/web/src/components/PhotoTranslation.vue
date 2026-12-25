<template>
  <div class="space-y-4">
    <!-- Above the photo: below it a question is out of sight on a phone held sideways. -->
    <slot />
    <PhotoStage ref="photoStage" :url="photo.url">
      <div v-if="busy" class="scan absolute inset-0 overflow-hidden" />
      <template v-if="!original">
        <div
          v-for="block in drawn"
          :key="block.key"
          class="lit absolute grid items-center overflow-hidden rounded-sm"
          :class="block.centred ? 'justify-items-center' : 'justify-items-start'"
          :style="[block.box, { '--turn': block.turn }]"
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
      <!-- One soft block a pair, a flag before each line: which line is whose must be plain without reading either. -->
      <ul class="space-y-2">
        <li v-for="(block, index) in blocks" :key="index" class="space-y-1 rounded-xl bg-surface-muted px-3 py-2.5 text-sm">
          <IconRow>
            <template #icon><LangFlag v-if="native" :class="FLAG" :code="native" /></template>
            <p class="break-words font-semibold">{{ block.translation }}</p>
          </IconRow>
          <IconRow>
            <template #icon><LangFlag v-if="lang" :class="FLAG" :code="lang" /></template>
            <!-- An Arabic line still begins beside its flag, not at the far edge. -->
            <p class="break-words text-left text-ink-muted" :lang="lang" dir="auto">{{ block.text }}</p>
          </IconRow>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { Eye, EyeOff } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { t } from "../lib/i18n";
import { above, boxStyle, fitText, grown, inkOf, LINE_HEIGHT, type Measure, printedLines, roomAround, widened } from "../lib/photo-overlay";
import type { PreparedPhoto } from "../lib/photo-prepare";
import { settings } from "../lib/settings-store";
import type { PhotoBlock } from "../lib/types";
import LangFlag from "./LangFlag.vue";
import PhotoStage from "./PhotoStage.vue";
import IconRow from "./word/IconRow.vue";

const props = defineProps<{ photo: PreparedPhoto; blocks: readonly PhotoBlock[]; lang: string | undefined; busy: boolean }>();

const FLAG = "mt-[calc((1lh_-_1.25rem)/2)] !size-5";
const native = computed(() => settings.value?.nativeLang);

/** How far from the middle of the photo a text may be and still be a centred one. */
const CENTRED = 0.04;
/** The texts light up one after another; from this one on together, or a long page would never settle. */
const LAST_TURN = 10;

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
  if (!pen || props.blocks.length === 0) return [];
  const image = pen.getImageData(0, 0, canvas.width, canvas.height);
  return props.blocks.flatMap((block, key) => {
    if (!block.box) return [];
    const { x, y, width: w, height: h } = block.box;
    const side = (share: number, whole: number) => Math.max(1, Math.round(share * whole));
    const { data } = pen.getImageData(
      Math.floor(x * canvas.width),
      Math.floor(y * canvas.height),
      side(w, canvas.width),
      side(h, canvas.height),
    );
    const colours = inkOf(data);
    const box = grown(block.box, canvas);
    const room = roomAround(image, box, colours.paper);
    return [{ key, text: block.translation, original: block.text, box: { ...box, height: box.height + room.bottom }, room, ...colours }];
  });
});

const drawn = computed(() => {
  const { canvas } = props.photo;
  const stage = { width: width.value, height: (width.value * canvas.height) / canvas.width };
  if (stage.width === 0) return [];
  const printedBoxes = placed.value.map(({ box }) => box);
  return placed.value.map(({ key, text, original: source, box, room, paper, ink }) => {
    const printed = above(box, printedBoxes);
    const middle = Math.abs(printed.x + printed.width / 2 - 0.5) < CENTRED;
    // Wide enough for one line as tall as the original; a paragraph has its width already.
    const line = (printed.height * stage.height) / LINE_HEIGHT;
    const size = { width: printed.width * stage.width, height: printed.height * stage.height };
    const oneLine = printedLines(source, size, measure) === 1;
    const place = oneLine ? widened(printed, room, (measure(text) * line) / stage.width, middle) : printed;
    const fit = fitText(text, { width: place.width * stage.width, height: size.height }, measure);
    const colour = `rgb(${paper.join(" ")})`;
    return {
      key,
      text: fit.lines.join("\n"),
      turn: Math.min(key, LAST_TURN),
      centred: fit.turned || (fit.lines.length === 1 && middle),
      // The soft edge melts the patch into a paper that is never quite one colour.
      box: { ...boxStyle(place), backgroundColor: colour, boxShadow: `0 0 3px 1px ${colour}` },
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

<style scoped>
/* The tint stays with reduced motion too: the photo itself says that it is being read. */
.scan {
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
}
.scan::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(transparent 60%, color-mix(in srgb, var(--color-primary) 55%, transparent) 98%, white);
  animation: scan 1.8s ease-in-out infinite;
}
@keyframes scan {
  from {
    transform: translateY(-100%);
  }
  to {
    transform: translateY(40%);
  }
}

/* What has been translated lights up once, then the photo is just a photo again. */
.lit::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  border: 2px solid var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 30%, transparent);
  opacity: 0;
  animation: lit 1.4s ease-out calc(var(--turn) * 70ms) backwards;
}
@keyframes lit {
  0%,
  35% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
</style>
