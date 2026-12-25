<template>
  <!-- On a page opened from the Path: what to do here is over, this leads on to the next stage. -->
  <nav :aria-label="t('web.learn.hub.path.title')" class="rounded-2xl bg-primary-soft text-primary-soft-fg">
    <div v-if="!languages && !failed" class="flex min-h-16 items-center px-4" role="status" :aria-label="t('web.common.loading')">
      <div class="skeleton h-5 w-48 rounded-lg" />
    </div>
    <div v-else-if="training" class="flex min-h-16 flex-wrap items-center gap-3 px-4 py-3">
      <Route class="size-6 shrink-0" aria-hidden="true" />
      <p class="min-w-0 flex-1 basis-48 text-base font-semibold">{{ training }}</p>
      <button type="button" class="btn-secondary" @click="practiced"><Check class="size-5" aria-hidden="true" />{{ t("web.path.practiced") }}</button>
    </div>
    <a v-else :href="next.href" class="state-layer flex min-h-16 items-center gap-3 rounded-2xl px-4 py-2" @click="open">
      <Route class="size-6 shrink-0" aria-hidden="true" />
      <span class="min-w-0 flex-1">
        <span class="block text-sm">{{ next.caption }}</span>
        <span class="block text-base font-semibold">{{ next.title }}</span>
      </span>
      <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
    </a>
  </nav>
</template>

<script setup lang="ts">
import { Check, ChevronRight, Route } from "lucide-vue-next";
import { computed, watch } from "vue";
import { t } from "../lib/i18n";
import { me } from "../lib/me-store";
import { isPlainClick } from "../lib/navigation";
import { currentStep, nextStage, type PathStage, stageHref } from "../lib/path-stage";
import { toast } from "../lib/toast";
import { planBegun, usePath } from "../lib/use-path";

const PATH = "/path/";

const props = defineProps<{ stage: PathStage }>();
const emit = defineEmits<{ go: [href: string] }>();

const { languages, failed, load, save } = usePath();
const plan = computed(() => languages.value?.find(({ lang }) => lang === props.stage.lang)?.plan ?? null);

/** The step being practised. Nothing in the app can tell that it was, so the learner says so. */
const training = computed(() => {
  if (props.stage.task !== "practice" || !plan.value) return null;
  const step = currentStep(plan.value);
  return step && plan.value.tasks.some(({ id, done }) => id === "practice" && !done) ? t(`web.path.step.${step.id}`) : null;
});

const next = computed(() => {
  const task = plan.value && nextStage(plan.value, props.stage.task);
  if (plan.value && task) {
    const title = t(`web.path.task.${task.id}`, { count: task.count, target: task.target });
    return { href: stageHref(props.stage.lang, plan.value, task.id), caption: t("web.rules.next"), title };
  }
  return { href: PATH, caption: t("web.learn.hub.path.title"), title: t("web.path.open") };
});

function open(event: MouseEvent): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("go", next.value.href);
}

function practiced(): void {
  // The Path waits for this save before it reads the plan (`usePath`), so it opens with the practice ticked.
  void save({ lang: props.stage.lang, practicedToday: true }).then(() => failed.value && toast(t("web.common.error")));
  emit("go", PATH);
}

// Read anew at every stage: what was done on the way changes what is left.
watch(() => props.stage.task, load, { immediate: true });
watch(me, () => planBegun(props.stage.lang), { immediate: true });
</script>
