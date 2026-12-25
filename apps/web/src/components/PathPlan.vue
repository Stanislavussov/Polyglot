<template>
  <!-- From the level found to the next one: where it leads, what to do today, and the steps on the way. -->
  <article class="card">
    <h2 id="path-level" tabindex="-1" class="text-2xl font-semibold outline-none">{{ level.title }}</h2>
    <p class="mt-2 text-base">{{ level.text }}</p>
    <div class="mt-4 flex gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-primary-soft-fg">
      <Flag class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <p class="min-w-0 text-base"><span class="font-semibold">{{ t("web.path.goal", { level: plan.goal }) }}</span><br />{{ t("web.path.arrival", { date: arrival }) }}</p>
    </div>
    <CardFold class="mt-2" plain :label="t('web.path.change')">
      <div class="space-y-5 pt-2">
        <div>
          <p id="path-minutes" class="mb-2 text-sm font-medium">{{ t("web.path.minutes") }}</p>
          <div class="flex flex-wrap gap-2" role="group" aria-labelledby="path-minutes">
            <ToggleChip v-for="pace in plan.arrivals" :key="pace.minutes" :pressed="pace.minutes === plan.minutes" @click="emit('save', { lang, minutes: pace.minutes })">
              {{ t("web.path.minutesOption", { n: pace.minutes }) }}
            </ToggleChip>
          </div>
        </div>
        <div>
          <p class="mb-2 text-sm font-medium">{{ t("web.level.question") }}</p>
          <GoalLevels v-model:saving="goalSaving" :only="lang" :from="plan.level" />
        </div>
      </div>
    </CardFold>
  </article>

  <article class="card" aria-labelledby="path-today">
    <h2 id="path-today" class="text-xl font-bold">{{ t("web.path.today") }}</h2>
    <ul class="mt-3 space-y-1">
      <li v-for="task in plan.tasks" :key="task.id" class="flex min-h-11 items-center gap-3 text-base">
        <component :is="task.done ? CircleCheck : Circle" :class="['size-6 shrink-0', task.done ? 'text-primary' : 'text-control-line']" aria-hidden="true" />
        <span :class="['min-w-0', task.done && 'text-ink-muted']">{{ t(`web.path.task.${task.id}`, { count: task.count, target: task.target }) }}<span v-if="task.done" class="sr-only"> – {{ t("web.path.done") }}</span></span>
      </li>
    </ul>
    <p v-if="!nextTask" role="status" class="mt-3 text-base font-semibold">{{ t("web.path.todayDone") }}</p>
    <div v-else class="mt-4 flex flex-wrap gap-3">
      <a :href="nextHref" class="btn-primary">{{ t("web.path.start") }}</a>
      <button v-if="nextTask.id === 'practice'" type="button" class="btn-secondary" @click="emit('save', { lang, practicedToday: true })">
        <Check class="size-5" aria-hidden="true" />{{ t("web.path.practiced") }}
      </button>
    </div>
  </article>

  <article class="card" aria-labelledby="path-steps">
    <h2 id="path-steps" class="text-xl font-bold">{{ t("web.path.program", { level: plan.level }) }}</h2>
    <ol class="mt-3 space-y-1">
      <li v-for="(step, index) in plan.steps" :key="step.id">
        <button v-if="step.done" type="button" class="state-layer -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-2 text-left text-base text-ink-muted" aria-pressed="true" @click="toggle(step.id)">
          <CircleCheck class="size-6 shrink-0 text-primary" aria-hidden="true" /><span class="min-w-0">{{ t(`web.path.step.${step.id}`) }}</span>
        </button>
        <div v-else-if="step.id === currentStep?.id" class="my-2 rounded-2xl bg-surface-muted p-4" aria-current="step">
          <p class="flex gap-3 text-base font-semibold"><span class="w-6 shrink-0 text-center" aria-hidden="true">{{ index + 1 }}</span><span class="min-w-0">{{ t(`web.path.step.${step.id}`) }}</span></p>
          <p class="mt-2 text-base text-ink-muted">{{ t("web.path.stepHint") }}</p>
          <div class="mt-4 flex flex-wrap gap-3">
            <a v-for="mode in practice" :key="mode.page" :href="mode.href" class="btn-secondary max-w-full !px-4"><component :is="mode.icon" class="size-5 shrink-0" aria-hidden="true" /><span class="min-w-0">{{ t(`web.learn.hub.${mode.page}.title`) }}</span></a>
            <button type="button" class="btn-secondary" @click="toggle(step.id)"><Check class="size-5" aria-hidden="true" />{{ t("web.path.stepDone") }}</button>
          </div>
        </div>
        <p v-else class="flex min-h-11 items-center gap-3 text-base"><span class="w-6 shrink-0 text-center text-ink-muted" aria-hidden="true">{{ index + 1 }}</span><span class="min-w-0">{{ t(`web.path.step.${step.id}`) }}</span></p>
      </li>
    </ol>
    <p v-if="!currentStep" role="status" class="mt-3 text-base font-semibold">{{ t("web.path.stepsDone") }}</p>
    <CardFold class="mt-3" plain :label="t('web.path.testAbout')" :open="!currentStep">
      <p class="text-base text-ink-muted">{{ t("web.path.level.scope") }}</p>
      <p v-if="opensAt" class="mt-2 text-base text-ink-muted">{{ t("web.path.level.wait", { date: longDate(opensAt) }) }}</p>
      <button v-else type="button" class="btn-secondary mt-3" @click="emit('test')">{{ t("web.path.level.again") }}</button>
    </CardFold>
  </article>
</template>

<script setup lang="ts">
import { Check, Circle, CircleCheck, Flag } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { modeOf } from "../lib/learn-modes";
import { longDate, monthAndYear } from "../lib/long-date";
import { featureAccess } from "../lib/paid-features";
import type { LevelSummary, PathPatch, PathPlan } from "../lib/types";
import CardFold from "./CardFold.vue";
import GoalLevels from "./GoalLevels.vue";
import ToggleChip from "./ToggleChip.vue";

const props = defineProps<{ lang: string; level: LevelSummary; plan: PathPlan; opensAt: string | null }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: []; test: [] }>();

const arrival = computed(() => {
  const pace = props.plan.arrivals.find(({ minutes }) => minutes === props.plan.minutes);
  return pace ? monthAndYear(pace.at) : "";
});
const nextTask = computed(() => props.plan.tasks.find(({ done }) => !done) ?? null);
const currentStep = computed(() => props.plan.steps.find(({ done }) => !done) ?? null);
/** Only what opens for this learner; collecting words is open to everyone. */
const practice = computed(() => {
  const modes = (currentStep.value ?? props.plan.steps[0])?.practice.filter((page) => featureAccess(page) === "ok") ?? [];
  return (modes.length > 0 ? modes : (["pick"] as const)).map(modeOf);
});
const nextHref = computed(() => {
  if (nextTask.value?.id === "review") return "/review/";
  return nextTask.value?.id === "words" ? modeOf("pick").href : practice.value[0]?.href;
});

function toggle(id: string): void {
  const steps = props.plan.steps.filter((step) => (step.id === id ? !step.done : step.done)).map((step) => step.id);
  emit("save", { lang: props.lang, steps });
}

// The goal belongs to the settings: once it is stored there, the date here is out of date.
const goalSaving = ref(false);
watch(goalSaving, (now, before) => {
  if (before && !now) emit("reload");
});
</script>
