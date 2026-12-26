<template>
  <!-- The way up as one ridge: a mark for each level, the flag on the goal, a light where the learner stands. The day done
       pitches a tent. Everything it says stands in words beside it. The sky and the slopes are those of the learner's own
       hour and season (`lib/sky.ts`): they only please the eye. -->
  <div :class="['picture climb', sky.light, sky.season]" aria-hidden="true">
    <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 320 160" preserveAspectRatio="xMidYMax meet">
      <ClimbSky :light="sky.light" :dawn="[58, 74]" :dusk="[92, 64]" />
      <path d="M-400 128L-120 96L-30 112L34 74L66 92L112 52L150 84L196 44L236 78L300 40L360 82L480 60L760 110V400H-400z" class="far" />
      <path v-if="snow" :d="snow" class="snow" />
      <path d="M-400 146L-60 132L10 116L70 124L128 92L170 108L232 66L290 94L380 62L520 104L760 120V400H-400z" class="mid" />
      <path :d="`${CLIMB_ROUTE}L292 50L318 66L352 104L420 126L760 140V400H-400V150z`" class="near" />
      <path d="M270 27L292 50L284 72L300 98L286 124L306 160L320 400H760V140L420 126L352 104L318 66L292 50z" class="shade" />
      <path :d="CLIMB_ROUTE" class="route" />
      <path v-if="here" :d="here.passed" class="route passed" />
      <g v-for="mark in CLIMB_MARKS" :key="mark.level">
        <circle :cx="mark.at[0]" :cy="mark.at[1]" r="3.2" :class="['mark', isPassed(mark.level) && 'passed']" />
        <text :x="mark.at[0] + 3" :y="mark.at[1] + 15" :class="['label', mark.level === flag && 'goal']">{{ mark.level }}</text>
      </g>
      <g :transform="`translate(${markOf(flag).join(' ')})`">
        <path d="M0 0V-22" class="pole" /><path d="M0-22L15-17L0-11z" class="cloth" />
      </g>
      <g v-for="{ companion, foot, face } in climbers" :key="companion.id">
        <path :d="`M${foot.join(' ')}L${face.join(' ')}`" class="stem" />
        <circle :cx="face[0]" :cy="face[1]" r="8.5" class="face" />
        <MonsterFigure :monster="companion.monster" face="smile" :x="face[0] - 6" :y="face[1] - 6.5" width="12" height="13" />
      </g>
      <g v-if="here" :transform="`translate(${here.at.join(' ')})`">
        <template v-if="camp"><path d="M-11 3L0-13L11 3z" class="tent" /><path d="M-4 3L0-6L4 3z" class="lamp" /></template>
        <template v-else><circle r="9" class="halo" /><circle r="4.6" class="you" /></template>
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { CLIMB_MARKS, CLIMB_ROUTE, climbPosition, markOf } from "../lib/climb";
import { GOAL_LEVELS } from "../lib/learning-langs";
import { pathSkills } from "../lib/path-stage";
import { snowOn } from "../lib/sky";
import type { Climber } from "../lib/climb-together";
import type { PathPlan } from "../lib/types";
import { useSky } from "../vue/sky";
import ClimbSky from "./ClimbSky.vue";
import MonsterFigure from "./MonsterFigure.vue";

/** Without a plan nobody knows yet where the learner stands, so only the way itself is drawn. */
const props = defineProps<{ plan?: PathPlan | null; camp?: boolean; climbers?: Climber[] }>();

const sky = useSky();

/** The tops of the far ridge but the one behind the name of C2, with how steeply each falls to the left and to the right. */
const TOPS = [[34, 74, 0.59, 0.56], [112, 52, 0.87, 0.84], [196, 44, 0.87, 0.85]] as const;
const snow = computed(() => snowOn(TOPS, sky.value.season));

const flag = computed(() => props.plan?.goal ?? "C2");
const here = computed(() => {
  if (!props.plan) return null;
  const skills = pathSkills(props.plan);
  return climbPosition(props.plan.level, skills.filter(({ done }) => done).length, skills.length);
});
const isPassed = (level: PathPlan["level"]): boolean =>
  props.plan != null && GOAL_LEVELS.indexOf(level) < GOAL_LEVELS.indexOf(props.plan.level);
</script>

<style scoped src="../styles/picture.css"></style>
<style scoped src="../styles/climb.css"></style>
<style scoped>
.label {
  fill: color-mix(in srgb, var(--light) 78%, var(--tone));
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 700;
}
/* The strip of a low screen (ClimbCard) is too small for words. */
@media (max-width: 1023.98px) and (max-height: 640px) {
  .label {
    display: none;
  }
}
.label.goal {
  fill: var(--gold);
}
.stem {
  stroke: var(--light);
  stroke-width: 1.2;
}
.face {
  fill: var(--paper);
  stroke: var(--light);
  stroke-width: 1.2;
}
</style>
