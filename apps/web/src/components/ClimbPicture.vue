<template>
  <!-- The way up as one ridge: a mark for each level, the flag on the goal, a light where the learner stands. The day done
       brings the night and a tent. Everything it says stands in words beside it. -->
  <div class="picture climb" :class="{ night }" aria-hidden="true">
    <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 320 160" preserveAspectRatio="xMidYMax meet">
      <circle cx="62" cy="42" r="15" class="sun" />
      <g v-if="night" class="stars"><circle v-for="[x, y] in STARS" :key="x" :cx="x" :cy="y" r="1.1" /></g>
      <path d="M-400 128L-120 96L-30 112L34 74L66 92L112 52L150 84L196 44L236 78L300 40L360 82L480 60L760 110V400H-400z" class="far" />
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
        <template v-if="night"><path d="M-11 3L0-13L11 3z" class="tent" /><path d="M-4 3L0-6L4 3z" class="lamp" /></template>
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
import type { Climber } from "../lib/climb-together";
import type { PathPlan } from "../lib/types";
import MonsterFigure from "./MonsterFigure.vue";

/** Without a plan nobody knows yet where the learner stands, so only the way itself is drawn. */
const props = defineProps<{ plan?: PathPlan | null; night?: boolean; climbers?: Climber[] }>();

const STARS = [[24, 22], [98, 16], [126, 30], [164, 12], [206, 24], [238, 8], [304, 14]] as const;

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
<style scoped>
.climb {
  --tone: color-mix(in srgb, var(--color-kids-blue) 34%, var(--color-monster-graphite));
  position: relative;
  overflow: hidden;
}
.climb.night {
  --tone: color-mix(in srgb, var(--color-kids-blue) 26%, var(--ink));
}
.sun {
  fill: color-mix(in srgb, var(--gold) 80%, var(--tone));
}
.night .sun {
  fill: var(--paper);
}
.stars {
  fill: var(--light);
  opacity: 0.7;
}
.far {
  fill: color-mix(in srgb, var(--tone) 78%, var(--light));
  opacity: 0.45;
}
.mid {
  fill: color-mix(in srgb, var(--tone) 84%, var(--ink));
}
.near {
  fill: color-mix(in srgb, var(--tone) 34%, var(--ink));
}
.shade {
  fill: var(--ink);
  opacity: 0.35;
}
.route {
  fill: none;
  stroke: var(--light);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 0.1 6;
}
.route.passed {
  stroke: var(--gold);
  stroke-width: 3;
  stroke-dasharray: none;
}
.mark {
  fill: color-mix(in srgb, var(--tone) 34%, var(--ink));
  stroke: var(--light);
  stroke-width: 1.8;
}
.mark.passed {
  fill: var(--gold);
  stroke: var(--gold);
}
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
.pole {
  stroke: var(--light);
  stroke-width: 1.8;
  stroke-linecap: round;
}
.cloth,
.you,
.lamp {
  fill: var(--gold);
}
.you {
  stroke: var(--light);
  stroke-width: 2;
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
.halo {
  fill: color-mix(in srgb, var(--gold) 35%, transparent);
}
.tent {
  fill: var(--clay);
}
</style>
