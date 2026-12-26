<template>
  <!-- Today first, with one button; under it the way it is a part of. -->
  <ClimbCard :plan="plan" :night="!nextTask" aria-labelledby="path-today">
    <h2 id="path-today" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.path.today") }}</h2>
    <ul class="mt-4 space-y-3">
      <li v-for="task in plan.tasks" :key="task.id" class="flex items-start gap-3 text-base">
        <component :is="task.done ? CircleCheck : Circle" :class="['size-6 shrink-0', task.done ? 'text-primary' : 'text-control-line']" aria-hidden="true" />
        <span class="min-w-0">
          <span :class="task.done ? 'text-ink-muted' : task === nextTask && 'font-semibold'">{{ t(`web.path.task.${task.id}`, { count: task.count, target: task.target }) }}<span v-if="task.done" class="sr-only"> – {{ t("web.path.done") }}</span></span>
          <span v-if="task.id === 'practice' && ofDay" class="block text-sm text-ink-muted">{{ ofDay.title }}</span>
          <span v-if="task.id === 'words' && topic" class="block break-words text-sm text-ink-muted">{{ t("web.path.topics.today", { topic: topicName(topic) }) }}</span>
        </span>
      </li>
    </ul>
    <template v-if="nextTask">
      <div class="page-action mt-6 flex">
        <a :href="stageHref(lang, plan, nextTask.id)" class="btn-primary" @click="nextTask.id === 'practice' && openScene($event)">{{ t(underWay ? "web.rules.next" : "web.path.start") }}</a>
      </div>
      <a v-if="game" :href="game.href" class="mt-2 inline-flex min-h-11 items-center text-base text-ink-muted underline underline-offset-4 hover:text-ink" @click="emit('play')">{{ t("web.path.inGame", { game: game.name }) }}</a>
    </template>
    <template v-else>
      <p role="status" class="mt-4 text-base font-semibold">{{ t("web.path.todayDone") }}</p>
      <a :href="stageHref(lang, plan, more)" class="btn-secondary mt-4" @click="more === 'practice' && openScene($event)">{{ t("web.path.more") }}</a>
    </template>
  </ClimbCard>

  <article v-if="plan.advice" class="card" aria-labelledby="path-advice">
    <h2 id="path-advice" class="text-xl font-bold">{{ t("web.path.advice.title") }}</h2>
    <p class="mt-2 max-w-prose text-base">{{ plan.advice.text }}</p>
    <button v-if="plan.advice.minutes && plan.advice.minutes !== plan.minutes" type="button" class="btn-secondary mt-4" @click="emit('save', { lang, minutes: plan.advice.minutes })">
      {{ t("web.path.advice.pace", { n: plan.advice.minutes }) }}
    </button>
  </article>

  <article class="card" aria-labelledby="path-my-topics">
    <h2 id="path-my-topics" class="text-xl font-bold">{{ t("web.path.topics.mine") }}</h2>
    <ul v-if="topic" class="mt-3 flex flex-wrap gap-2">
      <li v-for="item in myTopics" :key="item" class="max-w-full break-words rounded-xl bg-surface-muted px-4 py-2 text-base">{{ topicName(item) }}</li>
    </ul>
    <p v-else class="mt-1 text-base text-ink-muted">{{ t("web.path.topics.invite") }}</p>
    <button type="button" class="btn-secondary mt-4" @click="emit('topics')">{{ t(topic ? "web.path.topics.change" : "web.path.topics.choose") }}</button>
  </article>

  <article class="card" aria-labelledby="path-steps">
    <h2 id="path-steps" class="text-xl font-bold">{{ t("web.path.program", { level: plan.level }) }}</h2>
    <p class="mt-1 text-base text-ink-muted">{{ level.title }}. {{ t("web.path.goal", { level: plan.goal }) }}</p>
    <template v-if="stage && current">
      <h3 class="mt-5 text-base font-semibold">{{ stage.title }}</h3>
      <div class="mt-2 rounded-2xl bg-surface-muted p-4" aria-current="step">
        <h4 class="text-base font-semibold">{{ current.title }}</h4>
        <p class="mt-2 text-base">{{ current.scene }}</p>
        <div class="mt-4 flex flex-wrap gap-3">
          <a :href="skillHref(lang, current.id)" class="btn-secondary" @click="emit('open', $event, current.id)">{{ t("web.path.task.practice") }}</a>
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
      <CardFold class="py-1" plain :icon="Flag" :label="t('web.path.change')">
        <PathPace class="pt-2" :lang="lang" :plan="plan" @save="emit('save', $event)" @reload="emit('reload')" />
        <button type="button" class="btn-secondary mt-5" @click="emit('leave')">{{ t("web.path.choice.free") }}</button>
      </CardFold>
      <CardFold class="py-1" plain :icon="ListChecks" :label="t('web.path.testAbout')" :open="!current">
        <p class="text-base text-ink-muted">{{ t("web.path.level.scope") }}</p>
        <p v-if="opensAt" class="mt-2 text-base text-ink-muted">{{ t("web.path.level.wait", { date: longDate(opensAt) }) }}</p>
        <button v-else type="button" class="btn-secondary mt-3" @click="emit('test')">{{ t("web.path.level.again") }}</button>
      </CardFold>
    </div>
  </article>
</template>

<script setup lang="ts">
import { currentSkill } from "@polyglot/core/current-skill";
import { Check, Circle, CircleCheck, Flag, ListChecks } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { longDate } from "../lib/long-date";
import { featureAccess } from "../lib/paid-features";
import { gameOf, skillHref, skillOfDay, stageHref } from "../lib/path-stage";
import { myTopics, topicName, topicsFrom } from "../lib/path-topics";
import type { LevelSummary, PathPatch, PathPlan } from "../lib/types";
import CardFold from "./CardFold.vue";
import ClimbCard from "./ClimbCard.vue";
import PathPace from "./PathPace.vue";
import PathSkillRow from "./PathSkillRow.vue";

const props = defineProps<{ lang: string; level: LevelSummary; plan: PathPlan; opensAt: string | null }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: []; test: []; topics: []; leave: []; open: [event: MouseEvent, id: string]; play: [] }>();

const nextTask = computed(() => props.plan.tasks.find(({ done }) => !done) ?? null);
const underWay = computed(() => props.plan.started || props.plan.tasks.some(({ done }) => done));
/** The same words another way: the button above stays the one to press. */
const game = computed(() => {
  const found = nextTask.value && gameOf(props.lang, nextTask.value.id, (id) => featureAccess(id) === "ok");
  return found && { href: found.href, name: t(`web.learn.hub.${found.page}.title`) };
});
const topic = computed(() => topicsFrom()[0] ?? null);
const current = computed(() => currentSkill(props.plan));
const ofDay = computed(() => skillOfDay(props.plan));
const stage = computed(() => props.plan.stages.find(({ skills }) => skills.some(({ id }) => id === current.value?.id)) ?? null);
const restOfStage = computed(() => stage.value?.skills.filter(({ id }) => id !== current.value?.id) ?? []);
const otherStages = computed(() => props.plan.stages.filter(({ id }) => id !== stage.value?.id));
/** A day without a scene is the day of someone whose plan has none to play. */
const more = computed(() => (props.plan.tasks.some(({ id }) => id === "practice") ? "practice" : "words"));

function openScene(event: MouseEvent): void {
  if (ofDay.value) emit("open", event, ofDay.value.id);
}
</script>
