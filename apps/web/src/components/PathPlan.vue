<template>
  <!-- Today first, with one button; under it the way it is a part of. -->
  <ClimbCard :plan="plan" :camp="!nextTask" :climbers="climbersOn(lang, companions ?? [])" aria-labelledby="path-today">
    <template v-if="!inSheet" #over><PathNote :note="plan.note" @save="(note) => emit('save', { lang, note })" /></template>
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
  <article v-if="!inSheet" class="card !py-2">
    <PathSummary :plan="plan" @pace="(minutes) => emit('save', { lang, minutes })" />
    <CardFold id="plan-steps" class="py-1" plain :icon="Mountain" :label="t('web.path.program', { level: plan.level })" :open="!current">
      <button type="button" class="inline-flex min-h-11 items-center text-left text-base text-ink-muted underline underline-offset-4 hover:text-ink" @click="paceOpen = true">{{ t(plan.short ? "web.path.changeShort" : "web.path.level.change") }}</button>
      <template v-if="!current">
        <p role="status" class="mt-3 text-base font-semibold">{{ t("web.path.stepsDone") }}</p>
        <PathTestAgain class="mt-3" :tested="tested" :opens-at="opensAt" @test="emit('test')" />
      </template>
      <section v-for="group in plan.stages" :key="group.id" class="mt-4">
        <h3 class="text-base font-semibold">{{ group.title }}</h3>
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
    <PathSettings
      v-model:pace-open="paceOpen"
      :lang="lang"
      :level="level"
      :tested="tested"
      :plan="plan"
      :opens-at="opensAt"
      @save="emit('save', $event)"
      @reload="emit('reload')"
      @test="emit('test')"
      @leave="emit('leave')"
    />
  </article>
</template>

<script setup lang="ts">
import { currentSkill } from "@polyglot/core/current-skill";
import { ChevronRight, History, Mountain } from "lucide-vue-next";
import { computed, ref } from "vue";
import { climbersOn, companions } from "../lib/climb-together";
import { t } from "../lib/i18n";
import { featureAccess } from "../lib/paid-features";
import { hasAscent } from "../lib/path-choice";
import { TASK_ICON } from "../lib/path-icons";
import { placeIn } from "../lib/path-place";
import { type DayPart, dayParts, PART_NAME, partOf, skillOfDay, stageDue, stageHref, TASK_ACTION } from "../lib/path-stage";
import { lastRandom, randomActivity } from "../lib/random-activity";
import type { PathLanguage, PathPatch, PathPlan } from "../lib/types";
import CardFold from "./CardFold.vue";
import ClimbCard from "./ClimbCard.vue";
import ListMark from "./ListMark.vue";
import PathNote from "./PathNote.vue";
import PathSettings from "./PathSettings.vue";
import PathSkillRow from "./PathSkillRow.vue";
import PathSummary from "./PathSummary.vue";
import PathTestAgain from "./PathTestAgain.vue";
import PathTogether from "./PathTogether.vue";

/** `inSheet`: the end of a first step, the day alone. The rest opens sheets of its own and waits on the page. */
const props = defineProps<{ lang: string; level: NonNullable<PathLanguage["level"]>; tested: boolean; plan: PathPlan; opensAt: string | null; inSheet?: boolean }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: []; test: []; leave: []; open: [event: MouseEvent, id: string]}>();

/** The level is looked for among the steps to it as well; it is set with the goal. */
const paceOpen = ref(false);
const place = computed(() => placeIn(props.lang));
const parts = computed(() => dayParts(props.plan));
/** Where the learner left off; else the first thing still to do. */
const nextTask = computed(() => stageDue(props.plan, place.value));
const nowPart = computed(() => nextTask.value && partOf(nextTask.value.id));
/** The stage a line leads to. Of the part under way it is the one the button names, also when an earlier stage was skipped. */
const taskOf = (part: DayPart) => (part.id === nowPart.value && nextTask.value ? nextTask.value.id : part.task.id);
const current = computed(() => currentSkill(props.plan));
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
