<template>
  <!-- Today first, with one button; under it the way it is a part of. -->
  <ClimbCard :plan="plan" :night="!nextTask" aria-labelledby="path-today">
    <h2 id="path-today" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.path.today") }}</h2>
    <ul class="mt-4 space-y-3">
      <li v-for="task in plan.tasks" :key="task.id" class="flex items-start gap-3 text-base">
        <component :is="task.done ? CircleCheck : Circle" :class="['size-6 shrink-0', task.done ? 'text-primary' : 'text-control-line']" aria-hidden="true" />
        <span class="min-w-0">
          <span :class="task.done ? 'text-ink-muted' : task === nextTask && 'font-semibold'">{{ t(`web.path.task.${task.id}`, { count: task.count, target: task.target }) }}<span v-if="task.done" class="sr-only"> – {{ t("web.path.done") }}</span></span>
          <span v-if="task.id === 'practice' && practice" class="block text-sm text-ink-muted">{{ t(practice) }}</span>
          <span v-if="task.id === 'words' && plan.eased" class="block text-sm text-ink-muted">{{ t("web.path.eased") }}</span>
          <span v-if="task.id === 'learn'" class="block text-sm text-ink-muted">{{ t("web.path.learnHint") }}</span>
          <span v-if="task.id === 'words' && topic" class="block break-words text-sm text-ink-muted">{{ t("web.path.topics.today", { topic: topicName(topic) }) }}</span>
        </span>
      </li>
    </ul>
    <div v-if="nextTask" class="page-action mt-6 flex">
      <a :href="stageHref(lang, plan, nextTask.id)" class="btn-primary" @click="begin">{{ t(underWay ? "web.rules.next" : "web.path.start") }}</a>
    </div>
    <template v-else>
      <p role="status" class="mt-4 text-base font-semibold">{{ t("web.path.todayDone") }}</p>
      <a :href="stageHref(lang, plan, 'practice')" class="btn-secondary mt-4">{{ t("web.path.more") }}</a>
    </template>
  </ClimbCard>

  <article v-if="plan.checkup" class="card" aria-labelledby="path-checkup">
    <h2 id="path-checkup" class="text-xl font-bold">{{ t("web.path.checkup") }}</h2>
    <p class="mt-2 break-words text-base">{{ plan.checkup.good }}</p>
    <p class="mt-2 break-words text-base">{{ plan.checkup.next }}</p>
    <div class="mt-4 flex flex-wrap gap-2">
      <button type="button" class="btn-secondary max-sm:w-full" @click="answer('ok')">{{ t("web.path.checkup.ok") }}</button>
      <button v-if="plan.checkup.changed" type="button" class="btn-secondary max-sm:w-full" @click="answer('kept')">{{ t("web.path.checkup.keep") }}</button>
    </div>
  </article>

  <article class="card" aria-labelledby="path-my-topics">
    <h2 id="path-my-topics" tabindex="-1" class="outline-none text-xl font-bold">{{ t("web.path.topics.mine") }}</h2>
    <ul v-if="topic" class="mt-3 flex flex-wrap gap-2">
      <li v-for="item in myTopics" :key="item" class="max-w-full break-words rounded-xl bg-surface-muted px-4 py-2 text-base">{{ topicName(item) }}</li>
    </ul>
    <p v-else class="mt-1 text-base text-ink-muted">{{ t("web.path.topics.invite") }}</p>
    <button type="button" class="btn-secondary mt-4" @click="emit('topics')">{{ t(topic ? "web.path.topics.change" : "web.path.topics.choose") }}</button>
  </article>

  <article class="card" aria-labelledby="path-steps">
    <h2 id="path-steps" class="text-xl font-bold">{{ t("web.path.program", { level: plan.level }) }}</h2>
    <p class="mt-1 text-base text-ink-muted">{{ level.title }}. {{ t("web.path.goal", { level: plan.goal }) }}</p>
    <ol class="mt-4 space-y-1">
      <li v-for="(step, index) in plan.steps" :key="step.id">
        <button v-if="step.done" type="button" class="state-layer -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-2 text-left text-base text-ink-muted" aria-pressed="true" @click="toggle(step.id)">
          <CircleCheck class="size-6 shrink-0 text-primary" aria-hidden="true" /><span class="min-w-0">{{ t(`web.path.step.${step.id}`) }}</span>
        </button>
        <div v-else-if="step.id === current?.id" class="my-2 rounded-2xl bg-surface-muted p-4" aria-current="step">
          <p class="flex gap-3 text-base font-semibold"><span class="w-6 shrink-0 text-center" aria-hidden="true">{{ index + 1 }}</span><span class="min-w-0">{{ t(`web.path.step.${step.id}`) }}</span></p>
          <p class="mt-2 text-base text-ink-muted">{{ t("web.path.stepHint") }}</p>
          <button type="button" class="btn-secondary mt-4" @click="toggle(step.id)"><Check class="size-5" aria-hidden="true" />{{ t("web.path.stepDone") }}</button>
        </div>
        <p v-else class="flex min-h-11 items-center gap-3 text-base"><span class="w-6 shrink-0 text-center text-ink-muted" aria-hidden="true">{{ index + 1 }}</span><span class="min-w-0">{{ t(`web.path.step.${step.id}`) }}</span></p>
      </li>
    </ol>
    <p v-if="!current" role="status" class="mt-3 text-base font-semibold">{{ t("web.path.stepsDone") }}</p>
    <CardFold class="mt-3" plain :label="t('web.path.change')">
      <PathPace class="pt-2" :lang="lang" :plan="plan" @save="emit('save', $event)" @reload="emit('reload')" />
      <button type="button" class="btn-secondary mt-5" @click="emit('leave')">{{ t("web.path.choice.free") }}</button>
    </CardFold>
    <CardFold plain :label="t('web.path.testAbout')" :open="!current">
      <p class="text-base text-ink-muted">{{ t("web.path.level.scope") }}</p>
      <p v-if="opensAt" class="mt-2 text-base text-ink-muted">{{ t("web.path.level.wait", { date: longDate(opensAt) }) }}</p>
      <button v-else type="button" class="btn-secondary mt-3" @click="emit('test')">{{ t("web.path.level.again") }}</button>
    </CardFold>
  </article>
</template>

<script setup lang="ts">
import { Check, Circle, CircleCheck } from "lucide-vue-next";
import { computed, nextTick } from "vue";
import { markStep } from "../lib/first-steps";
import { t } from "../lib/i18n";
import { longDate } from "../lib/long-date";
import { currentStep, practiceText, stageHref } from "../lib/path-stage";
import { myTopics, topicName, topicsFrom } from "../lib/path-topics";
import type { CheckupAnswer, LevelSummary, PathPatch, PathPlan } from "../lib/types";
import CardFold from "./CardFold.vue";
import ClimbCard from "./ClimbCard.vue";
import PathPace from "./PathPace.vue";

const props = defineProps<{ lang: string; level: LevelSummary; plan: PathPlan; opensAt: string | null }>();
const emit = defineEmits<{ save: [patch: PathPatch]; checkup: [day: string, answer: CheckupAnswer]; reload: []; test: []; topics: []; leave: [] }>();

const nextTask = computed(() => props.plan.tasks.find(({ done }) => !done) ?? null);
const underWay = computed(() => props.plan.started || props.plan.tasks.some(({ done }) => done));
const topic = computed(() => topicsFrom()[0] ?? null);
const current = computed(() => currentStep(props.plan));
const practice = computed(() => practiceText(props.plan));

/** Here and not on the page it opens: a game has no bar to tell that the day is under way. */
function begin(): void {
  if (props.plan.started) return;
  markStep("planBegun");
  emit("save", { lang: props.lang, started: true });
}

/** The card goes with its buttons: the focus moves on to what takes its place. */
async function answer(said: CheckupAnswer): Promise<void> {
  if (props.plan.checkup) emit("checkup", props.plan.checkup.day, said);
  await nextTick();
  document.getElementById("path-my-topics")?.focus({ preventScroll: true });
}

function toggle(id: string): void {
  const steps = props.plan.steps.filter((step) => (step.id === id ? !step.done : step.done)).map((step) => step.id);
  emit("save", { lang: props.lang, steps });
}
</script>
