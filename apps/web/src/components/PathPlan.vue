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
        <button type="button" class="btn-secondary" @click="emit('leave')">{{ t("web.path.choice.free") }}</button>
      </div>
    </CardFold>
  </article>

  <article class="card" aria-labelledby="path-today">
    <h2 id="path-today" class="text-xl font-bold">{{ t("web.path.today") }}</h2>
    <ul class="mt-3 space-y-1">
      <li v-for="task in plan.tasks" :key="task.id" class="flex min-h-11 items-center gap-3 text-base">
        <component :is="task.done ? CircleCheck : Circle" :class="['size-6 shrink-0', task.done ? 'text-primary' : 'text-control-line']" aria-hidden="true" />
        <span :class="['min-w-0', task.done && 'text-ink-muted']">{{ t(`web.path.task.${task.id}`, { count: task.count, target: task.target }) }}<template v-if="task.id === 'practice' && !task.done && ofDay">: {{ ofDay.title }}</template><span v-if="task.done" class="sr-only"> – {{ t("web.path.done") }}</span></span>
      </li>
    </ul>
    <p v-if="!nextTask" role="status" class="mt-3 text-base font-semibold">{{ t("web.path.todayDone") }}</p>
    <div v-else class="page-action mt-4 flex flex-wrap gap-3">
      <a :href="nextHref" class="btn-primary" @click="nextTask.id === 'practice' && ofDay && emit('open', $event, ofDay.id)">{{ t("web.path.start") }}</a>
    </div>
  </article>

  <article class="card" aria-labelledby="path-steps">
    <h2 id="path-steps" class="text-xl font-bold">{{ t("web.path.program", { level: plan.level }) }}</h2>
    <template v-if="stage && current">
      <p class="mt-1 text-base text-ink-muted">{{ stage.title }}</p>
      <div class="mt-3 rounded-2xl bg-surface-muted p-4" aria-current="step">
        <h3 class="text-base font-semibold">{{ current.title }}</h3>
        <p class="mt-2 text-base">{{ current.scene }}</p>
        <div class="mt-4 flex flex-wrap gap-3">
          <a :href="skillHref(lang, current.id)" class="btn-primary" @click="emit('open', $event, current.id)">{{ t("web.path.task.practice") }}</a>
          <button type="button" class="btn-secondary" @click="emit('save', { lang, skill: { id: current.id, done: true } })"><Check class="size-5" aria-hidden="true" />{{ t("web.path.stepDone") }}</button>
        </div>
      </div>
      <ul v-if="restOfStage.length > 0" class="mt-2">
        <PathSkillRow v-for="skill in restOfStage" :key="skill.id" :lang="lang" :skill="skill" @open="(event, id) => emit('open', event, id)" />
      </ul>
    </template>
    <p v-else role="status" class="mt-3 text-base font-semibold">{{ t("web.path.stepsDone") }}</p>
    <div class="mt-3 divide-y divide-line border-t border-line">
      <CardFold v-for="other in otherStages" :key="other.id" class="py-1" plain :icon="other.skills.every(({ done }) => done) ? CircleCheck : Circle" :label="other.title">
        <ul>
          <PathSkillRow v-for="skill in other.skills" :key="skill.id" :lang="lang" :skill="skill" @open="(event, id) => emit('open', event, id)" />
        </ul>
      </CardFold>
      <CardFold class="py-1" plain :icon="Flag" :label="t('web.path.testAbout')" :open="!current">
        <p class="text-base text-ink-muted">{{ t("web.path.level.scope") }}</p>
        <p v-if="opensAt" class="mt-2 text-base text-ink-muted">{{ t("web.path.level.wait", { date: longDate(opensAt) }) }}</p>
        <button v-else type="button" class="btn-secondary mt-3" @click="emit('test')">{{ t("web.path.level.again") }}</button>
      </CardFold>
    </div>
  </article>
</template>

<script setup lang="ts">
import { Check, Circle, CircleCheck, Flag } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { longDate, monthAndYear } from "../lib/long-date";
import { currentSkill, skillHref, skillOfDay, stageHref } from "../lib/path-stage";
import type { LevelSummary, PathPatch, PathPlan } from "../lib/types";
import CardFold from "./CardFold.vue";
import GoalLevels from "./GoalLevels.vue";
import PathSkillRow from "./PathSkillRow.vue";
import ToggleChip from "./ToggleChip.vue";

const props = defineProps<{ lang: string; level: LevelSummary; plan: PathPlan; opensAt: string | null }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: []; test: []; leave: []; open: [event: MouseEvent, id: string] }>();

const arrival = computed(() => {
  const pace = props.plan.arrivals.find(({ minutes }) => minutes === props.plan.minutes);
  return pace ? monthAndYear(pace.at) : "";
});
const nextTask = computed(() => props.plan.tasks.find(({ done }) => !done) ?? null);
const current = computed(() => currentSkill(props.plan));
const ofDay = computed(() => skillOfDay(props.plan));
const stage = computed(() => props.plan.stages.find(({ skills }) => skills.some(({ id }) => id === current.value?.id)) ?? null);
const restOfStage = computed(() => stage.value?.skills.filter(({ id }) => id !== current.value?.id) ?? []);
const otherStages = computed(() => props.plan.stages.filter(({ id }) => id !== stage.value?.id));
const nextHref = computed(() => (nextTask.value ? stageHref(props.lang, props.plan, nextTask.value.id) : undefined));

// The goal belongs to the settings: once it is stored there, the date here is out of date.
const goalSaving = ref(false);
watch(goalSaving, (now, before) => {
  if (before && !now) emit("reload");
});
</script>
