<template>
  <!-- The day's plan over the whole site: it says which stage is due or asked here, and leads on to the next one. -->
  <nav v-if="shown && !nextOnPage" ref="bar" :aria-label="t(pathTitle)" class="path-bar" :style="{ '--path-bar-bottom': `${dockHeight + GAP}px` }">
    <div v-if="!languages && !failed" class="flex min-h-11 flex-1 items-center" role="status" :aria-label="t('web.common.loading')">
      <div class="skeleton h-5 w-48 rounded-lg" />
    </div>
    <template v-else>
      <!-- How far the day is: a part fills up as it goes; new words are half-way once they are saved.
           Not on a phone: it took the room of the stage's name, and the count beside the name says the same. -->
      <span v-if="parts.length > 1" class="flex w-16 shrink-0 gap-1 max-sm:hidden" aria-hidden="true">
        <span v-for="part in parts" :key="part.id" class="relative h-1 flex-1 overflow-hidden rounded-full">
          <span class="absolute inset-0 bg-current opacity-25" />
          <span class="absolute inset-y-0 left-0 rounded-full bg-current transition-[width]" :style="{ width: `${part.share * 100}%` }" />
        </span>
      </span>
      <p class="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-sm font-semibold" aria-live="polite">
        <span class="sr-only">{{ text }}<template v-if="here?.done"> – {{ t("web.path.done") }}</template></span>
        <Check v-if="here?.done" class="size-5 shrink-0" aria-hidden="true" />
        <!-- Too long for one line, the count goes under the name: nothing is cut and no word is torn. -->
        <span class="flex min-w-0 flex-wrap gap-x-1.5 leading-5" aria-hidden="true">
          <span class="max-w-full hyphens-auto break-words">{{ here ? t(PART_NAME[partOf(here.id)]) : text }}</span>
          <span v-if="here && here.id !== 'practice' && !here.done" :class="['shrink-0 font-normal tabular-nums', !at && 'max-[359px]:hidden']">{{ here.count }} / {{ here.target }}</span>
        </span>
      </p>
      <a v-if="here?.done" :href="next.href" class="btn-primary shrink-0 !px-4 !py-0" :aria-label="`${next.label}: ${next.title}`" @click="open">
        {{ next.label }}<ChevronRight class="size-5" aria-hidden="true" />
      </a>
      <!-- Half-way through a stage the way on is a skip and says so: "Next" would read as the way to go on with it. -->
      <a v-else-if="at && plan && nextTask" :href="next.href" class="state-layer flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm" @click="open">{{ t("web.rules.skip") }}</a>
      <a v-else-if="!at || !plan" :href="next.href" class="state-layer flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-semibold" :aria-label="`${next.label}: ${next.title}`" @click="open">{{ next.label }}</a>
      <button v-if="!at" type="button" class="state-layer -ml-3 grid size-11 shrink-0 place-items-center rounded-full" :aria-label="t('web.push.noticeClose')" @click="putAway">
        <X class="size-5" aria-hidden="true" />
      </button>
    </template>
  </nav>
</template>

<script setup lang="ts">
import { Check, ChevronRight, X } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref, useTemplateRef, watch, watchEffect } from "vue";
import { t } from "../lib/i18n";
import { markStep } from "../lib/first-steps";
import { dockHeight, pathBarHeight } from "../lib/mobile-dock";
import { isPlainClick } from "../lib/navigation";
import { keptToday } from "../lib/kept-today";
import { nextOnPage, pathNext, placeIn, rememberPlace } from "../lib/path-place";
import { pathTitle } from "../lib/path-choice";
import { type DayStage, dayParts, nextStage, PART_NAME, PATH_LANG_KEY, partOf, planInUse, stageDue, stageHref, stageOfPage } from "../lib/path-stage";
import { refreshAfterWrites } from "../lib/server-writes";
import { toast } from "../lib/toast";
import type { PageName, PathLanguage, PathPlan } from "../lib/types";
import { usePath } from "../lib/use-path";

const PATH = "/path/";
const GAP = 8;

/** `stage`: the address says the page was opened as a stage. Without it the bar goes by the page and by what is still to do. */
const props = defineProps<{ stage: DayStage | null; page: PageName }>();
const emit = defineEmits<{ go: [href: string] }>();

// The bar of a day under way stands from the first frame: coming with the answer, it would push the page's own buttons up.
// Under a new name when the shape of the plan changes: the old one would not draw.
const known = keptToday<PathLanguage[]>("web.pathBar.known.4");
const { languages, failed, load, refresh, save } = usePath(known.read());
watch(languages, (now) => known.write(now?.some(({ plan: day }) => day?.started) ? now : null));
const used = computed(() => languages.value && planInUse(languages.value, props.stage?.lang ?? localStorage.getItem(PATH_LANG_KEY)));
const lang = computed(() => props.stage?.lang ?? used.value?.lang ?? "");
const plan = computed(() => (used.value?.lang === lang.value ? used.value.plan : null));
const place = computed(() => placeIn(lang.value));
const due = computed(() => plan.value && stageDue(plan.value, place.value));
const shown = computed(() => props.stage !== null || Boolean(plan.value?.started && due.value));
/** The stage this page is; null on a page that is none of the plan. */
const at = computed(() => props.stage?.task ?? (plan.value && stageOfPage(plan.value, props.page)));
const here = computed(() => (at.value ? (plan.value?.tasks.find(({ id }) => id === at.value) ?? null) : due.value));

const taskText = (task: PathPlan["tasks"][number]) => t(`web.path.task.${task.id}`, { count: task.count, target: task.target });

const text = computed(() => (here.value ? taskText(here.value) : t(pathTitle.value)));

const parts = computed(() => (plan.value ? dayParts(plan.value) : []));

const nextTask = computed(() => plan.value && (at.value ? nextStage(plan.value, at.value) : due.value));
const next = computed(() => {
  const task = nextTask.value;
  if (!plan.value || !task) return { href: PATH, label: t("web.path.open"), title: t("web.path.todayDone") };
  const href = stageHref(lang.value, plan.value, task.id, place.value?.skill);
  return { href, label: t(at.value ? "web.rules.next" : "web.rules.goOn"), title: taskText(task) };
});

function open(event: MouseEvent): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("go", next.value.href);
}

/** On every device, until Start is pressed again. */
function putAway(): void {
  void save({ lang: lang.value, started: false }).then(() => failed.value && toast(t("web.common.error")));
}

// Read anew at every page: what was done on the way changes what is left.
const read = ref(false);
watch(
  () => [props.page, props.stage?.task],
  async () => {
    if (props.stage) rememberPlace({ lang: props.stage.lang, task: props.stage.task });
    read.value = false;
    await load();
    read.value = true;
  },
  { immediate: true },
);

// A stage opened from the Path sets the day going. Told once: a save that failed would otherwise be tried without end.
let told = false;
watch(plan, (now) => {
  if (told || !props.stage || !now || now.started) return;
  told = true;
  markStep("planBegun");
  void save({ lang: props.stage.lang, started: true });
});
const behind = refreshAfterWrites(refresh);

watchEffect(() => {
  const day = plan.value;
  // Not read yet is no reason to say there is no plan: the page waits for it.
  if (!shown.value || (!day && read.value)) pathNext.value = null;
  else
    pathNext.value = {
      after: at.value,
      ...next.value,
      left: here.value ? here.value.target - here.value.count : 0,
      settled: day !== null && read.value && !behind.value,
    };
});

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
  pathNext.value = null;
});
</script>
