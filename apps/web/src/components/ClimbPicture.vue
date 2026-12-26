<template>
  <!-- The way up as one ridge: a mark for each level, the flag on the goal, a light where the learner stands. The day done
       pitches a tent. Everything it says stands in words beside it. The sky and the slopes are those of the learner's own
       hour and season (`lib/sky.ts`): they only please the eye. -->
  <div :class="['picture climb', sky.light, sky.season]" aria-hidden="true">
    <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 320 160" preserveAspectRatio="xMidYMax meet">
      <path v-if="sky.light === 'night'" d="M66 24A17 17 0 1 0 80 48A14 14 0 0 1 66 24z" class="moon" />
      <circle v-else :cx="SUN[sky.light][0]" :cy="SUN[sky.light][1]" r="15" class="sun" />
      <g v-if="sky.light === 'night'" class="stars"><circle v-for="[x, y] in STARS" :key="x" :cx="x" :cy="y" r="1.1" /></g>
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
import { useSky } from "../lib/sky";
import type { Climber } from "../lib/climb-together";
import type { PathPlan } from "../lib/types";
import MonsterFigure from "./MonsterFigure.vue";

/** Without a plan nobody knows yet where the learner stands, so only the way itself is drawn. */
const props = defineProps<{ plan?: PathPlan | null; camp?: boolean; climbers?: Climber[] }>();

const STARS = [[24, 22], [98, 16], [126, 30], [164, 12], [206, 24], [238, 8], [304, 14]] as const;

/** Low over the ridge in the morning and in the evening, half behind it. */
const SUN = { dawn: [58, 74], day: [62, 40], dusk: [92, 64] } as const;

const sky = useSky();

/** The tops of the far ridge but the one behind the name of C2, with how steeply each falls to the left and to the right. */
const TOPS = [[34, 74, 0.59, 0.56], [112, 52, 0.87, 0.84], [196, 44, 0.87, 0.85]] as const;
/** Deep in winter, what is left of it in spring. */
const snow = computed(() => {
  const deep = { winter: 14, spring: 7, summer: 0, autumn: 0 }[sky.value.season];
  if (!deep) return "";
  return TOPS.map(([x, y, left, right]) => {
    const [from, to] = [x - deep / left, x + deep / right];
    return `M${x} ${y}L${from} ${y + deep}L${(from + x) / 2} ${y + deep * 0.8}L${x} ${y + deep * 1.15}L${(x + to) / 2} ${y + deep * 0.8}L${to} ${y + deep}z`;
  }).join("");
});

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
  position: relative;
  overflow: hidden;
  background: linear-gradient(var(--sky), var(--low));
}
/* The light of the hour: the sky above, the sky over the ridge, and how much of it the slopes take on (--tone). */
.dawn {
  --sky: color-mix(in srgb, var(--color-kids-blue) 30%, var(--color-monster-graphite));
  --low: color-mix(in srgb, var(--clay) 60%, var(--gold));
  --tone: color-mix(in srgb, var(--clay) 45%, var(--slate));
}
.day {
  --sky: color-mix(in srgb, var(--color-kids-blue) 52%, var(--color-monster-graphite));
  --low: color-mix(in srgb, var(--color-kids-blue) 34%, var(--paper));
  --tone: color-mix(in srgb, var(--color-kids-blue) 34%, var(--color-monster-graphite));
}
.dusk {
  --sky: color-mix(in srgb, var(--slate) 62%, var(--ink));
  --low: color-mix(in srgb, var(--color-monster-ginger) 62%, var(--color-monster-graphite));
  --tone: color-mix(in srgb, var(--clay) 50%, var(--ink));
}
.night {
  --sky: color-mix(in srgb, var(--color-kids-blue) 14%, var(--ink));
  --low: color-mix(in srgb, var(--color-kids-blue) 30%, var(--ink));
  --tone: color-mix(in srgb, var(--color-kids-blue) 26%, var(--ink));
}
.winter {
  --land: color-mix(in srgb, var(--color-kids-blue) 20%, color-mix(in srgb, var(--color-monster-silver) 60%, var(--color-monster-graphite)));
}
.spring {
  --land: color-mix(in srgb, var(--color-monster-green) 62%, var(--color-monster-yellow));
}
.summer {
  --land: color-mix(in srgb, var(--color-monster-green) 74%, var(--color-monster-ginger));
}
.autumn {
  --land: color-mix(in srgb, var(--color-monster-ginger) 70%, var(--color-monster-yellow));
}
.sun {
  fill: var(--gold);
}
.dusk .sun {
  fill: color-mix(in srgb, var(--color-monster-ginger) 45%, var(--gold));
}
.moon {
  fill: var(--paper);
}
.stars {
  fill: var(--light);
  opacity: 0.7;
}
.far {
  fill: color-mix(in srgb, var(--tone) 72%, var(--low));
}
.snow {
  fill: color-mix(in srgb, var(--light) 72%, var(--tone));
}
.mid {
  fill: color-mix(in srgb, var(--land) 40%, var(--tone));
}
/* Dark in every light and season: the names of the levels stand on it. */
.near {
  fill: color-mix(in srgb, color-mix(in srgb, var(--land) 60%, var(--tone)) 42%, var(--ink));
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
