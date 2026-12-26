<template>
  <!-- Today first, with one button; under it the way it is a part of. -->
  <ClimbCard :plan="plan" :camp="!nextTask" :climbers="climbersOn(lang, companions ?? [])" aria-labelledby="path-today">
    <template #over><PathNote :note="plan.note" @save="(note) => emit('save', { lang, note })" /></template>
    <h2 id="path-today" tabindex="-1" class="text-2xl font-semibold outline-none">{{ plan.short ? t("web.short.day", { day: plan.short.day, days: plan.short.days }) : t("web.path.today") }}</h2>
    <!-- What is still to do can be begun from its own line, in any order. Nothing says so but the
         button's own action: arrows and joining lines were noise beside it. -->
    <ol class="mt-2">
      <li v-for="part in parts" :key="part.id" :data-done="part.done || undefined" :aria-current="part.id === nowPart ? 'step' : undefined">
        <component
          :is="part.done ? 'div' : 'a'"
          v-bind="part.done ? {} : { href: stageHref(lang, plan, taskOf(part), place?.skill) }"
          :class="['-mx-2 flex min-h-11 items-start gap-3 rounded-2xl px-2 py-2.5 text-base', !part.done && 'state-layer']"
          @click="!part.done && part.id === 'practice' && openScene($event)"
        >
          <ListMark :icon="TASK_ICON[part.task.id]" :done="part.done" :now="part.id === nowPart" />
          <span class="min-w-0 flex-1">
            <span :class="part.done ? 'text-ink-muted' : part.id === nowPart && 'font-semibold'"><span :class="part.done && 'line-through'">{{ t(PART_NAME[part.id]) }}</span><span v-if="part.done" class="sr-only"> – {{ t("web.path.done") }}</span></span>
            <!-- Only of the one to do now, and what is left of it: "10 of 20" did not say whether ten were done or still to do. -->
            <span v-if="part.id === nowPart && nextTask" class="block break-words text-sm text-ink-muted">{{ part.id === "practice" ? ofDay?.title : t("web.path.left", { n: nextTask.target - nextTask.count }) }}</span>
          </span>
        </component>
      </li>
    </ol>
    <template v-if="nextTask">
      <div class="page-action mt-4 flex">
        <a :href="stageHref(lang, plan, nextTask.id, place?.skill)" class="btn-primary" @click="nextTask.id === 'practice' && openScene($event)">{{ t(TASK_ACTION[nextTask.id]) }}</a>
      </div>
    </template>
    <template v-else>
      <p role="status" class="mt-4 text-base font-semibold">{{ t("web.path.todayDone") }}</p>
      <a :href="random" class="btn-secondary mt-4" @click="openRandom">{{ t("web.path.random") }}</a>
    </template>
  </ClimbCard>

  <!-- All else is one card of folded rows: today is what the page is for. -->
  <article class="card !py-2">
    <PathSummary :plan="plan" @pace="(minutes) => emit('save', { lang, minutes })" />
    <CardFold id="plan-steps" class="py-1" plain :icon="Mountain" :label="t('web.path.program', { level: plan.level })" :open="!current">
      <p class="text-base text-ink-muted">{{ level.title }}.<template v-if="!plan.short"> {{ t("web.path.goal", { level: plan.goal }) }}</template></p>
      <button type="button" class="inline-flex min-h-11 items-center text-left text-base text-ink-muted underline underline-offset-4 hover:text-ink" @click="openLevel">{{ t(plan.short ? "web.path.changeShort" : "web.path.level.change") }}</button>
      <template v-if="!current">
        <p role="status" class="mt-3 text-base font-semibold">{{ t("web.path.stepsDone") }}</p>
        <PathTestAgain class="mt-3" :tested="tested" :opens-at="opensAt" @test="emit('test')" />
      </template>
      <section v-for="group in plan.stages" :key="group.id" class="mt-4">
        <h3 :class="['flex items-start gap-2 text-base font-semibold', stageColour(group)]">
          <span class="min-w-0">{{ group.title }}<span v-if="passed(group)" class="sr-only"> – {{ t("web.path.done") }}</span></span>
          <Check v-if="passed(group)" class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        </h3>
        <ul class="trail mt-1 [--gap:0rem] [--mark:1.375rem]">
          <PathSkillRow v-for="skill in group.skills" :key="skill.id" :lang="lang" :skill="skill" :now="skill.id === current?.id" @open="(event, id) => emit('open', event, id)" />
        </ul>
      </section>
    </CardFold>
    <PathTogether v-if="hasAscent" :lang="lang" />
    <div class="py-1">
      <a href="/path/history/" class="state-layer -mx-2 flex min-h-12 items-center gap-3 rounded-xl px-2 text-base font-medium">
        <History class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
        <span class="min-w-0 flex-1 py-2">{{ t("web.path.history.title") }}</span>
        <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
      </a>
    </div>
    <CardFold id="plan-settings" v-model:open="settingsOpen" class="py-1" plain :icon="SlidersHorizontal" :label="t('web.path.settings')">
      <div class="ml-2 divide-y divide-line border-l border-line pl-4">
        <CardFold id="plan-pace" v-model:open="paceOpen" class="py-1" plain :icon="Flag" :label="t(plan.short ? 'web.path.changeShort' : 'web.path.change')">
          <PathLevel class="pt-2" :level="level" :tested="tested" :opens-at="opensAt" @choose="(from) => emit('save', { lang, level: from })" @test="emit('test')" />
          <PathPace class="mt-6" :lang="lang" :plan="plan" @save="emit('save', $event)" @reload="emit('reload')" />
          <button type="button" class="btn-secondary mt-5 max-w-full whitespace-normal text-center" @click="emit('leave')">{{ t("web.path.other") }}</button>
        </CardFold>
        <CardFold id="plan-topics" class="py-1" plain :icon="Tags" :label="t('web.path.topics.mine')">
          <ul v-if="myTopics.length > 0" class="text-base">
            <li v-for="item in myTopics" :key="item" class="inline break-words [&:not(:last-child)]:after:content-['_·_']">{{ topicName(item) }}</li>
          </ul>
          <p v-else class="text-base text-ink-muted">{{ t("web.path.topics.invite") }}</p>
          <button type="button" class="btn-secondary mt-4 max-w-full whitespace-normal text-center" @click="emit('topics')">{{ t(myTopics.length > 0 ? "web.path.topics.change" : "web.path.topics.choose") }}</button>
        </CardFold>
        <CardFold v-if="reminders" id="plan-reminders" v-model:open="remindersOpen" class="py-1" plain :icon="Bell" :label="t('web.path.reminders')">
          <NotificationForm v-if="remindersOpen" study class="pt-1" />
        </CardFold>
      </div>
    </CardFold>
  </article>
</template>

<script setup lang="ts">
import { currentSkill } from "@polyglot/core/current-skill";
import { Bell, Check, ChevronRight, Flag, History, Mountain, SlidersHorizontal, Tags } from "lucide-vue-next";
import { computed, nextTick, ref } from "vue";
import { climbersOn, companions } from "../lib/climb-together";
import { t } from "../lib/i18n";
import { featureAccess } from "../lib/paid-features";
import { hasAscent } from "../lib/path-choice";
import { TASK_ICON } from "../lib/path-icons";
import { placeIn } from "../lib/path-place";
import { type DayPart, dayParts, PART_NAME, partOf, skillOfDay, stageDue, stageHref, TASK_ACTION } from "../lib/path-stage";
import { myTopics, topicName } from "../lib/path-topics";
import { lastRandom, randomActivity } from "../lib/random-activity";
import { reminders } from "../lib/settings-store";
import type { PathLanguage, PathPatch, PathPlan } from "../lib/types";
import CardFold from "./CardFold.vue";
import ClimbCard from "./ClimbCard.vue";
import ListMark from "./ListMark.vue";
import NotificationForm from "./NotificationForm.vue";
import PathLevel from "./PathLevel.vue";
import PathNote from "./PathNote.vue";
import PathPace from "./PathPace.vue";
import PathSkillRow from "./PathSkillRow.vue";
import PathSummary from "./PathSummary.vue";
import PathTestAgain from "./PathTestAgain.vue";
import PathTogether from "./PathTogether.vue";

const props = defineProps<{ lang: string; level: NonNullable<PathLanguage["level"]>; tested: boolean; plan: PathPlan; opensAt: string | null }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: []; test: []; topics: []; leave: []; open: [event: MouseEvent, id: string]}>();

const remindersOpen = ref(false);
const settingsOpen = ref(false);
const paceOpen = ref(false);

/** The level is looked for among the steps to it; it is set with the goal, two folds away. */
async function openLevel(): Promise<void> {
  settingsOpen.value = true;
  paceOpen.value = true;
  await nextTick();
  const select = document.getElementById("path-own-level");
  select?.scrollIntoView({ block: "center" });
  select?.focus({ preventScroll: true });
}
const place = computed(() => placeIn(props.lang));
const parts = computed(() => dayParts(props.plan));
/** Where the learner left off; else the first thing still to do. */
const nextTask = computed(() => stageDue(props.plan, place.value));
const nowPart = computed(() => nextTask.value && partOf(nextTask.value.id));
/** The stage a line leads to. Of the part under way it is the one the button names, also when an earlier stage was skipped. */
const taskOf = (part: DayPart) => (part.id === nowPart.value && nextTask.value ? nextTask.value.id : part.task.id);
const current = computed(() => currentSkill(props.plan));
type Stage = PathPlan["stages"][number];
const passed = ({ skills }: Stage) => skills.every(({ done }) => done);
/** Green once every step of it is done, yellow while the plan is at one of them. */
function stageColour(stage: Stage): string {
  if (passed(stage)) return "text-hue-green";
  return stage.skills.some(({ id }) => id === current.value?.id) ? "text-hue-yellow" : "";
}
const ofDay = computed(() => skillOfDay(props.plan, place.value?.skill));
/** The scene is one of them, unless the plan has none to play. */
const scene = computed(() => (props.plan.tasks.some(({ id }) => id === "practice") ? stageHref(props.lang, props.plan, "practice", place.value?.skill) : null));
// Drawn once a visit: the address must not change under the finger. The next visit draws another.
const chance = Math.random();
const last = lastRandom.read();
const random = computed(() => randomActivity({ lang: props.lang, scene: scene.value, access: featureAccess, last }, chance));

function openRandom(event: MouseEvent): void {
  lastRandom.write(random.value);
  if (random.value === scene.value) openScene(event);
}

function openScene(event: MouseEvent): void {
  if (ofDay.value) emit("open", event, ofDay.value.id);
}
</script>
