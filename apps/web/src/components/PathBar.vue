<template>
  <!-- The day's plan over the whole site: it says which stage is due or asked here, and leads on to the next one. -->
  <nav v-if="day.shown() && !client.dayPlace.get().onPage" ref="bar" :aria-label="t(pathTitle)" class="path-bar" :style="{ '--path-bar-bottom': `${dockHeight + GAP}px` }">
    <div v-if="!languages && !failed" class="flex min-h-11 flex-1 items-center" role="status" :aria-label="t('web.common.loading')">
      <div class="skeleton h-5 w-48 rounded-lg" />
    </div>
    <template v-else>
      <!-- How far the day is: a part fills up as it goes; new words are half-way once they are saved. -->
      <span v-if="parts.length > 1" :class="['flex w-16 shrink-0 gap-1 max-[359px]:hidden', (!at || here?.done) && 'max-sm:hidden']" aria-hidden="true">
        <span v-for="part in parts" :key="part.id" class="relative h-1 flex-1 overflow-hidden rounded-full">
          <span class="absolute inset-0 bg-current opacity-25" />
          <span class="absolute inset-y-0 left-0 rounded-full bg-current transition-[width]" :style="{ width: `${part.share * 100}%` }" />
        </span>
      </span>
      <!-- One line whatever the language: the page's own title says it whole, and so does the text for a screen reader. -->
      <p class="flex min-w-0 flex-1 gap-1.5 text-sm font-semibold" aria-live="polite">
        <span class="sr-only">{{ text }}<template v-if="here?.done"> – {{ t("web.path.done") }}</template></span>
        <Check v-if="here?.done" class="size-5 shrink-0" aria-hidden="true" />
        <span class="truncate" aria-hidden="true">{{ here ? t(PART_NAME[partOf(here.id)]) : text }}</span>
        <span v-if="here && here.id !== 'practice'" class="shrink-0 font-normal tabular-nums" aria-hidden="true">{{ here.count }} / {{ here.target }}</span>
      </p>
      <a v-if="here?.done" :href="next.href" class="btn-primary shrink-0 !px-4 !py-0" :aria-label="`${next.label}: ${next.title}`" @click="open">
        {{ next.label }}<ChevronRight class="size-5" aria-hidden="true" />
      </a>
      <!-- Half-way through a stage the way on is a skip and says so: "Next" would read as the way to go on with it. -->
      <a v-else-if="at && plan && nextTask" :href="next.href" class="state-layer flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm" @click="open">{{ t("web.rules.skip") }}</a>
      <a v-else-if="!at || !plan" :href="next.href" class="state-layer flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-semibold" :aria-label="`${next.label}: ${next.title}`" @click="open">{{ next.label }}</a>
      <button v-if="!at" type="button" class="state-layer -ml-3 grid size-11 shrink-0 place-items-center rounded-full" :aria-label="t('web.push.noticeClose')" @click="day.putAway">
        <X class="size-5" aria-hidden="true" />
      </button>
    </template>
  </nav>
</template>

<script setup lang="ts">
import { Check, ChevronRight, X } from "lucide-vue-next";
import { computed, onBeforeUnmount, useTemplateRef, watch } from "vue";
import { createPathBar } from "../client/path-bar";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { dockHeight, pathBarHeight } from "../vue/mobile-dock";
import { isPlainClick } from "../lib/navigation";
import { type DayStage, PART_NAME, partOf } from "../lib/path-stage";
import type { PageName } from "../lib/types";
import { pathTitle } from "../vue/study-way";
import { fieldsOf, useScreen } from "../vue/use-screen";

const GAP = 8;

/** `stage`: the address says the page was opened as a stage. Without it the bar goes by the page and by what is still to do. */
const props = defineProps<{ stage: DayStage | null; page: PageName }>();
const emit = defineEmits<{ go: [href: string] }>();

const day = useScreen(createPathBar, { page: props.page, stage: props.stage });
watch(() => ({ page: props.page, stage: props.stage }), day.turn);
const { languages, failed } = fieldsOf(day.plans);
const plan = computed(day.plan);
const at = computed(day.at);
const here = computed(day.here);
const text = computed(day.text);
const parts = computed(day.parts);
const nextTask = computed(day.nextTask);
const next = computed(day.next);

function open(event: MouseEvent): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("go", next.value.href);
}

// What floats or sticks at the foot of the page moves up by this much (AppShell).
const bar = useTemplateRef<HTMLElement>("bar");
function measure(): void {
  const panel = bar.value;
  pathBarHeight.value = panel && getComputedStyle(panel).position !== "static" ? panel.offsetHeight + GAP : 0;
}
const observer = new ResizeObserver(measure);
watch(
  bar,
  (panel) => {
    observer.disconnect();
    // At once, before the page is painted; the observer speaks a frame later.
    measure();
    if (panel) observer.observe(panel, { box: "border-box" });
  },
  { immediate: true, flush: "post" },
);
onBeforeUnmount(() => {
  observer.disconnect();
  pathBarHeight.value = 0;
});
</script>
