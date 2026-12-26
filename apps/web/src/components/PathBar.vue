<template>
  <!-- The day's plan over the whole site: it says which stage is due or asked here, and leads on to the next one. -->
  <nav v-if="stage || (plan?.started && due)" ref="bar" :aria-label="t('web.learn.hub.path.title')" class="path-bar" :style="{ '--path-bar-bottom': `${dockHeight + GAP}px` }">
    <div v-if="!languages && !failed" class="flex min-h-11 flex-1 items-center" role="status" :aria-label="t('web.common.loading')">
      <div class="skeleton h-5 w-48 rounded-lg" />
    </div>
    <template v-else>
      <component :is="here?.done ? CircleCheck : FlagTriangleRight" class="size-6 shrink-0 max-[359px]:hidden" aria-hidden="true" />
      <p class="min-w-0 flex-1 text-sm font-semibold md:text-base" aria-live="polite">{{ text }}<span v-if="here?.done" class="sr-only"> – {{ t("web.path.done") }}</span><span v-if="topic" class="block truncate text-sm font-normal">{{ t("web.path.topics.today", { topic: topicName(topic) }) }}</span></p>
      <button v-if="training" type="button" class="btn-secondary !px-4" @click="practiced"><Check class="size-5 shrink-0" aria-hidden="true" />{{ t("web.common.done") }}</button>
      <a v-else :href="next.href" :class="[here?.done ? 'btn-primary' : 'btn-secondary', 'shrink-0 !px-4']" :aria-label="`${next.label}: ${next.title}`" @click="open">
        {{ next.label }}<ChevronRight class="size-5" aria-hidden="true" />
      </a>
      <button v-if="!at" type="button" class="state-layer -ml-2 grid size-11 shrink-0 place-items-center rounded-full" :aria-label="t('web.push.noticeClose')" @click="putAway">
        <X class="size-5" aria-hidden="true" />
      </button>
    </template>
  </nav>
</template>

<script setup lang="ts">
import { Check, ChevronRight, CircleCheck, FlagTriangleRight, X } from "lucide-vue-next";
import { computed, onBeforeUnmount, useTemplateRef, watch } from "vue";
import { t } from "../lib/i18n";
import { markStep } from "../lib/first-steps";
import { dockHeight, pathBarHeight } from "../lib/mobile-dock";
import { isPlainClick } from "../lib/navigation";
import { currentStep, nextStage, PATH_LANG_KEY, type PathStage, planInUse, stageHref, stageOfPage } from "../lib/path-stage";
import { topicName, topicsFrom } from "../lib/path-topics";
import { refreshAfterWrites } from "../lib/server-writes";
import { toast } from "../lib/toast";
import type { PageName, PathLanguage, PathPlan } from "../lib/types";
import { usePath } from "../lib/use-path";

const PATH = "/path/";
const GAP = 8;

/** `stage`: the address says the page was opened as a stage. Without it the bar goes by the page and by what is still to do. */
const props = defineProps<{ stage: PathStage | null; page: PageName }>();
const emit = defineEmits<{ go: [href: string] }>();

// The bar of a day under way stands from the first frame: coming with the answer, it would push the page's own buttons up.
const KNOWN_KEY = "web.pathBar.known";
const today = new Date().toDateString();
function known(): PathLanguage[] | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KNOWN_KEY) ?? "null") as { day: string; languages: PathLanguage[] } | null;
    return kept?.day === today ? kept.languages : null;
  } catch {
    return null;
  }
}

const { languages, failed, load, refresh, save } = usePath(known());
watch(languages, (now) => {
  try {
    if (now?.some(({ plan: day }) => day?.started)) localStorage.setItem(KNOWN_KEY, JSON.stringify({ day: today, languages: now }));
    else localStorage.removeItem(KNOWN_KEY);
  } catch {
    // Storage off: the bar comes with the server's answer.
  }
});
const used = computed(() => languages.value && planInUse(languages.value, props.stage?.lang ?? localStorage.getItem(PATH_LANG_KEY)));
const lang = computed(() => props.stage?.lang ?? used.value?.lang ?? "");
const plan = computed(() => (used.value?.lang === lang.value ? used.value.plan : null));
const due = computed(() => plan.value?.tasks.find(({ done }) => !done) ?? null);
/** The stage this page is; null on a page that is none of the plan. */
const at = computed(() => props.stage?.task ?? (plan.value && stageOfPage(plan.value, props.page)));
const here = computed(() => (at.value ? (plan.value?.tasks.find(({ id }) => id === at.value) ?? null) : due.value));

const taskText = (task: PathPlan["tasks"][number]) => t(`web.path.task.${task.id}`, { count: task.count, target: task.target });

/** The step being practised. Nothing in the app can tell that it was, so the learner says so. */
const training = computed(() => {
  if (at.value !== "practice" || !here.value || here.value.done || !plan.value) return null;
  const step = currentStep(plan.value);
  return step && t(`web.path.step.${step.id}`);
});
const text = computed(() => training.value ?? (here.value ? taskText(here.value) : t("web.learn.hub.path.title")));

/** Words and practice are about the topic of the day; the cards to repeat are not. */
const topic = computed(() => (at.value === "words" || at.value === "practice" ? (topicsFrom()[0] ?? null) : null));

const next = computed(() => {
  const task = plan.value && (at.value ? nextStage(plan.value, at.value) : due.value);
  if (plan.value && task)
    return { href: stageHref(lang.value, plan.value, task.id), label: t("web.rules.next"), title: taskText(task) };
  return { href: PATH, label: t("web.learn.hub.path.title"), title: t("web.path.open") };
});

function open(event: MouseEvent): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("go", next.value.href);
}

function practiced(): void {
  // The Path waits for this save before it reads the plan (`usePath`), so it opens with the practice ticked.
  void save({ lang: lang.value, practicedToday: true }).then(() => failed.value && toast(t("web.common.error")));
  emit("go", PATH);
}

/** On every device, until Start is pressed again. */
function putAway(): void {
  void save({ lang: lang.value, started: false }).then(() => failed.value && toast(t("web.common.error")));
}

// Read anew at every page: what was done on the way changes what is left.
watch(() => [props.page, props.stage?.task], load, { immediate: true });

// A stage opened from the Path sets the day going. Told once: a save that failed would otherwise be tried without end.
let told = false;
watch(plan, (now) => {
  if (told || !props.stage || !now || now.started) return;
  told = true;
  markStep("planBegun");
  void save({ lang: props.stage.lang, started: true });
});
refreshAfterWrites(refresh);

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
