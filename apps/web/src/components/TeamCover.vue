<template>
  <!-- The cover of a shared dictionary: a plain one at first, another place every day once earned (lib/team-cover.ts). -->
  <figure>
    <div class="relative h-28 overflow-hidden rounded-2xl sm:h-44 lg:h-56">
      <svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" :class="['absolute inset-0 size-full', today.light]" aria-hidden="true">
        <defs>
          <linearGradient :id="`${key}-sky`" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" class="sky-top" /><stop offset=".85" class="sky-low" />
          </linearGradient>
        </defs>
        <rect width="400" height="120" :fill="`url(#${key}-sky)`" />
        <template v-if="today.light === 'night'">
          <circle v-for="[x, y, r] in STARS" :key="`${x}-${y}`" :cx="x" :cy="y" :r="r" class="star" />
          <path v-if="!inSpace" d="M66 14a15 15 0 1 0 14 22 13 13 0 0 1-14-22z" class="star" />
        </template>
        <circle v-else :cx="70" :cy="SUN_HEIGHT[today.light]" r="15" class="sun" />

        <path v-for="[paint, path] in SCENES[today.place]" :key="path" :d="path" :class="paint" />

        <path v-if="inSpace" d="M150 14l-26 12M214 8l-16 7" class="meteor" />
        <path v-else v-for="[paint, path] in today.passerBy ? PASSING[today.passerBy] : []" :key="path" :d="path" :class="paint" />
      </svg>
      <!-- As tall as the cover: in a team of ten a monster alone is too narrow for a finger. -->
      <div class="absolute inset-x-3 inset-y-0 flex justify-center">
        <component
          :is="pageOf(person) ? 'a' : 'span'"
          v-for="person in cover.people"
          :key="person.id"
          :href="pageOf(person)"
          :title="person.nickname"
          class="group flex min-w-0 max-w-16 flex-1 basis-0 items-end rounded-2xl pb-1.5 focus-visible:-outline-offset-2 sm:max-w-20"
        >
          <MonsterFigure
            :monster="person.monster"
            face="happy"
            :class="['h-14 w-full sm:h-20', pageOf(person) && 'transition-transform group-hover:-translate-y-1 group-active:scale-90']"
          />
          <span class="sr-only">{{ labelOf(person) }}</span>
        </component>
      </div>
    </div>
    <figcaption class="mt-2 text-sm text-ink-muted">{{ caption }}</figcaption>
  </figure>
</template>

<script setup lang="ts">
import { TEAM_REWARDS } from "@polyglot/core/rewards";
import { computed, useId } from "vue";
import { t } from "../lib/i18n";
import { coverFor, type Light, type PasserBy, type Place } from "../lib/team-cover";
import type { CoverPerson, TeamCover } from "../lib/types";
import MonsterFigure from "./MonsterFigure.vue";

const props = defineProps<{ cover: TeamCover }>();

/** `far`, `mid` and `near` are one silhouette colour, lighter with distance as in haze. The middle is kept for the monsters. */
type Paint =
  | "far" | "mid" | "near" | "water" | "snow" | "pale" | "red" | "glow" | "lamp" | "smoke" | "lava" | "spark"
  | "wave" | "moonground" | "crater" | "earth" | "land" | "planet" | "ring" | "aurora-a" | "aurora-b" | "cloud" | "speck" | "thread";
type Layer = readonly [Paint, string];

const pine = (x: number, base: number, height: number) =>
  `M${x} ${base - height}l${height * 0.17} ${height * 0.42}h${-height * 0.08}l${height * 0.2} ${height * 0.58}h${-height * 0.58}l${height * 0.2} ${-height * 0.58}h${-height * 0.08}z`;
const pines = (base: number, trees: readonly (readonly [x: number, height: number])[]) =>
  trees.map(([x, height]) => pine(x, base, height)).join("");
const windows = (places: readonly (readonly [x: number, y: number])[]) => places.map(([x, y]) => `M${x} ${y}h4v6h-4z`).join("");

const SCENES: Record<Place, readonly Layer[]> = {
  hills: [
    ["far", "M0 120V82q70-30 150-6t130-10 120 6v48z"],
    ["near", "M0 120v-16q110-16 220-4t180-6v26z"],
  ],
  city: [
    ["far", "M0 120V62h22V44h26v26h20V34h10V24h8v10h10v40h26V50h30v26h24V58h34v18h24V40h28v30h20V28l14-10 14 10v46h26V52h28v20h14v48z"],
    ["near", "M0 120V78h30V56h34v30h26V66h34v28h152V70h32V46h30v34h26V60h36v60z"],
    ["lamp", windows([[38, 62], [50, 62], [38, 76], [98, 74], [110, 74], [98, 88], [284, 78], [296, 78], [284, 92], [316, 54], [328, 54], [328, 68], [316, 82], [374, 68], [386, 68], [374, 84]])],
  ],
  peaks: [
    ["far", "M0 120V78l46-34 38 26 52-46 50 44 40-28 54 40 44-30 76 44v26z"],
    ["snow", "M136 24l-16 14 9-1 6 7 7-7 10 1zM46 44l-12 9 7-1 5 5 5-5 7 0zM226 40l-13 9 8-1 5 5 6-5 7 1z"],
    ["mid", "M0 120V92l60-26 58 30 66-24 70 24 60-32 86 36v20z"],
    ["near", "M0 120v-14q100-12 200-4t200-6v24z"],
  ],
  forest: [
    ["far", "M0 120V74q60-30 130-10t120-8 150 10v54z"],
    ["mid", `M0 120V96q200-14 400 0v24z${pines(98, [[18, 40], [44, 54], [70, 38], [104, 46], [136, 32], [252, 34], [284, 50], [312, 40], [344, 56], [376, 42]])}`],
    ["near", `M0 120v-12q200-10 400 0v12z${pines(114, [[4, 58], [32, 44], [58, 62], [88, 40], [306, 46], [334, 66], [364, 50], [394, 60]])}`],
  ],
  harbour: [
    ["far", "M0 90q50-22 110-8 30 6 50 8z"],
    ["water", "M0 88h400v32H0z"],
    ["wave", "M20 98h40M84 106h30M180 96h34M230 108h42M120 114h26"],
    ["pale", "M112 86V54q16 12 18 30zM108 86V62q-10 10-12 22z"],
    ["near", "M92 88h44l-8 8h-28z"],
    ["far", "M250 90q40-34 90-26t60-14v42H250z"],
    ["red", "M272 94V62l13-14 13 14v32zM350 94V54l14-15 14 15v40z"],
    ["pale", "M298 94V56l14-15 14 15v38zM378 94V62l13-14 9 9.700v36.300z"],
    ["mid", "M326 94V64l12-13 12 13v30z"],
    ["lamp", windows([[277, 66], [289, 66], [277, 79], [303, 60], [317, 60], [317, 74], [331, 68], [341, 80], [355, 58], [369, 58], [355, 72], [369, 72], [383, 66], [393, 79]])],
    ["near", "M256 120V94h144v26zM262 94v-5h5v5zM310 54l2-5 2 5zM362 52l2-5 2 5z"],
  ],
  volcano: [
    ["smoke", "M262 0q18 20 34 24h20q8-14 38-24z"],
    ["far", "M0 120V98l58-30 44 24 60-22 48 20 80-62h32l78 66v26z"],
    ["lava", "M290 28h32l10 9q-6 14-11 4-5 26-12 6-5 34-12 4-7 16-12-6-4 6-8-6z"],
    ["spark", "M288 23l-11-12M306 18V4M324 23l12-13"],
    ["near", "M0 120v-16l70-8 60 10 90-4 80 6 100-12v24z"],
  ],
  canyon: [
    ["far", "M0 120V64h34l6-22h48l8 24h30v54zM236 120V72h20l8-34h22l6 16h30l8 22h70v44z"],
    ["mid", "M0 120V86h20l8-14h40l12 22h40l8 10h150l10-24h22l6-20h30l10 26h54v34z"],
    ["near", "M0 120v-12q200-12 400 0v12zM40 110V84q0-4 4-4t4 4v9h6v-7q0-3 3-3t3 3v13H48v11zM352 110V78q0-5 5-5t5 5v32zM352 98h-12V86q0-3 3-3t3 3v6h6z"],
  ],
  fjord: [
    ["far", "M100 96l50-52 26 22 30-34 34 40 24-18 46 42z"],
    ["snow", "M206 32l-13 15 8-2 5 6 6-6 8 2zM150 44l-11 12 7-1 4 5 5-5 6 0z"],
    ["water", "M0 92h400v28H0z"],
    ["wave", "M110 100h40M170 110h36M230 100h30M250 114h34"],
    ["mid", "M0 120V20l34 14 22 30 30 10 26 26 22 20zM400 120V12l-30 22-10 24-34 14-16 28-34 20z"],
    ["red", "M116 60q18 4 34 0 5 14 0 26-18-4-34 0 5-14 0-26z"],
    ["near", "M132 54h3v44h-3zM98 88q-2-8 6-9-2 13 14 13h32q14 0 12-13 8 1 6 9-6 14-20 14h-30q-16 0-20-14z"],
  ],
  castle: [
    ["far", "M0 120V84l60-26 60 24 70-20 90 22 60-20 60 18v38z"],
    ["mid", "M236 120l24-34 26-12h66l22 14 26 32z"],
    ["near", "M272 82V50h5v5h5v-5h5v5h5v-5h5v12h14V34h5v5h5v-5h5v5h5v-5h5v28h12V44h5v5h5v-5h5v5h5v-5h5v38zM310 34l13-18 13 18zM279 50l5.5-1z"],
    ["red", "M323 16V6l14 4-14 4z"],
    ["lamp", "M320 46q3-4 6 0v8h-6zM282 62q2-3 4 0v7h-4zM356 58q2-3 4 0v7h-4z"],
    ["near", "M0 120v-14q120-14 240-2l160 4v12z"],
  ],
  moon: [
    ["earth", "M334 36a22 22 0 1 1-44 0 22 22 0 0 1 44 0z"],
    ["land", "M296 24q8-8 18-4 2 6-4 8t-4 8q-8 0-10-12zM316 38q8-4 14 0-2 12-10 14-6-6-4-14z"],
    ["moonground", "M0 120V98q60-14 130-6t140-4 130 8v24z"],
    ["crater", "M30 106q20-7 40 0-20 7-40 0zM310 104q24-8 48 0-24 8-48 0zM106 114q12-4 24 0-12 4-24 0z"],
    ["pale", "M352 96V74h1.500v22z"], ["red", "M353.5 74h16l-4 5 4 5h-16z"],
  ],
  saturn: [
    ["planet", "M342 44a32 32 0 1 1-64 0 32 32 0 0 1 64 0z"],
    ["ring", "M258 58q-8-8 50-22t60-6-46 22-64 6z"],
    ["earth", "M128 30a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"],
    ["far", "M0 120V96l40-14 26 12 40-18 50 22 60-10 70 14 50-20 64 20v18z"],
    ["near", "M0 120v-14q100-10 200-2t200-4v20z"],
  ],
  aurora: [
    ["aurora-b", "M0 40q60-40 120-8t120-10 160-6v26q-80-10-150 14t-130 0-120 14z"],
    ["aurora-a", "M0 62q70-36 140-8t130-16 130-8v18q-70-4-130 20t-140 0-130 14z"],
    ["far", "M0 120V88l50-26 40 24 60-34 50 36 60-28 50 30 40-22 50 26v26z"],
    ["snow", "M150 52l-15 9 8 0 7 5 6-5 7 1zM260 60l-13 7 7 0 6 4 6-4 7 0z"],
    ["near", `M0 120v-14q200-12 400 0v14z${pines(112, [[14, 40], [36, 52], [62, 36], [330, 42], [356, 56], [384, 44]])}`],
  ],
  launch: [
    ["far", "M0 120V96q100-14 200-6t200-4v34z"],
    ["near", "M334 104V34h4v70zM350 104V34h4v70zM336 40l16 10-16 10 16 10-16 10 16 10z"],
    ["lava", "M298 66h16l5 16-7 22-6-10-6 10-7-22z"],
    ["pale", "M306 6q13 12 13 32v28h-26V38q0-20 13-32z"],
    ["red", "M306 6q7 6 10 14h-20q3-8 10-14zM293 46l-9 14v12l9-6zM319 46l9 14v12l-9-6z"],
    ["earth", "M311 34a5 5 0 1 1-10 0 5 5 0 0 1 10 0z"],
    ["cloud", "M236 112q0-12 14-12 4-10 18-8 8-10 24-8 8-8 20-2 16-6 26 4 18-2 22 10 18-2 20 16z"],
    ["near", "M0 120v-12q200-8 400 0v12z"],
  ],
};

const PASSING: Record<PasserBy, readonly Layer[]> = {
  birds: [["thread", "M168 30q5-6 9 0 4-6 9 0M192 20q4-5 7 0 3-5 7 0M198 38q4-5 7 0 3-5 7 0"]],
  clouds: [["cloud", "M124 34q2-9 14-7 8-9 20 0 14-2 15 9h-48q-3 0-1-2zM196 22q2-7 11-5 7-7 16 0 11-1 12 7h-38q-2 0-1-2z"]],
  balloon: [["red", "M190 10q15 0 15 15 0 9-10 17h-10q-10-8-10-17 0-15 15-15z"], ["glow", "M190 10q5 0 5 15 0 9-3 17h-4q-3-8-3-17 0-15 5-15z"], ["thread", "M186 42l1 6M194 42l-1 6"], ["near", "M186 48h8v5h-8z"]],
  plane: [["wave", "M96 34l84-14"], ["pale", "M182 19l16-3 8-9h4l-4 8 9-1q5 0 5 2l-13 4-2 9h-3l-3-8-14 1z"]],
  snow: [["speck", "M110 18h.1M136 42h.1M160 14h.1M178 36h.1M204 20h.1M226 46h.1M244 12h.1M20 60h.1M40 14h.1M94 58h.1M270 40h.1M366 26h.1M388 54h.1M352 60h.1M150 66h.1M212 68h.1"]],
};

const SUN_HEIGHT: Record<Exclude<Light, "night">, number> = { dawn: 52, day: 26, dusk: 62 };
const STARS = [
  [22, 22, 1], [104, 46, 0.8], [118, 14, 1.3], [148, 32, 0.8], [172, 10, 1], [198, 42, 1.1], [226, 16, 0.8],
  [252, 34, 1.3], [278, 10, 0.8], [356, 58, 1], [372, 12, 1.3], [390, 38, 0.8], [36, 58, 0.8],
] as const;

const PAGES: Record<CoverPerson["relation"], ((id: number) => string) | null> = {
  me: () => "/monster/",
  friend: (id) => `/friends/profile/?with=${id}`,
  member: null,
};
const pageOf = ({ relation, id }: CoverPerson) => PAGES[relation]?.(id);
const labelOf = ({ relation, nickname }: CoverPerson) =>
  relation === "me" ? t("web.monster.title") : relation === "friend" ? `${t("web.friends.profile")}: ${nickname}` : nickname;

const key = useId();
const today = computed(() => coverFor(props.cover.teamDays, props.cover.sharedId, new Date()));
const caption = computed(() =>
  props.cover.teamDays > 0
    ? t("web.rewards.cover", { n: props.cover.teamDays })
    : t("web.rewards.firstCover", { n: TEAM_REWARDS[0].days }),
);
const inSpace = computed(() => today.value.place === "moon" || today.value.place === "saturn");
</script>

<style scoped>
.dawn {
  --top: color-mix(in srgb, var(--color-monster-violet) 50%, var(--color-monster-tile));
  --low: color-mix(in srgb, var(--color-monster-blush) 70%, var(--color-monster-blond));
  --shade: color-mix(in srgb, var(--color-monster-violet) 22%, var(--color-monster-tile));
}
.day {
  --top: color-mix(in srgb, var(--color-monster-drop) 50%, var(--color-monster-tile));
  --low: color-mix(in srgb, var(--color-monster-drop) 40%, var(--color-monster-silver));
  --shade: color-mix(in srgb, var(--color-monster-green) 30%, var(--color-monster-tile));
}
.dusk {
  --top: color-mix(in srgb, var(--color-monster-violet) 35%, var(--color-monster-tile));
  --low: color-mix(in srgb, var(--color-monster-ginger) 80%, var(--color-monster-rose));
  --shade: color-mix(in srgb, var(--color-monster-red) 14%, var(--color-monster-tile));
}
.night {
  --top: color-mix(in srgb, var(--color-monster-tile) 65%, var(--color-monster-shadow));
  --low: color-mix(in srgb, var(--color-monster-violet) 45%, var(--color-monster-tile));
  --shade: color-mix(in srgb, var(--color-monster-tile) 75%, var(--color-monster-shadow));
}
.sky-top { stop-color: var(--top); }
.sky-low { stop-color: var(--low); }
.far { fill: color-mix(in srgb, var(--low) 52%, var(--shade)); }
.mid { fill: color-mix(in srgb, var(--low) 24%, var(--shade)); }
.near { fill: var(--shade); }
.water { fill: color-mix(in srgb, var(--low) 40%, var(--top)); }
.sun { fill: color-mix(in srgb, var(--color-monster-gold) 55%, var(--color-monster-eye)); }
.star { fill: color-mix(in srgb, var(--color-monster-blond) 40%, var(--color-monster-eye)); }
.snow, .pale { fill: color-mix(in srgb, var(--low) 22%, var(--color-monster-silver)); }
.red { fill: color-mix(in srgb, var(--color-monster-red) 88%, var(--shade)); }
.glow, .lamp { fill: var(--color-monster-gold); }
.day .lamp { fill: var(--low); }
.lava { fill: color-mix(in srgb, var(--color-monster-yellow) 60%, var(--color-monster-ginger)); }
.smoke { fill: var(--shade); opacity: 0.35; }
.cloud { fill: color-mix(in srgb, var(--low) 45%, var(--color-monster-eye)); opacity: 0.85; }
.wave, .spark, .thread, .speck, .meteor { fill: none; stroke-linecap: round; }
.wave { stroke: var(--color-monster-eye); stroke-width: 1.4; opacity: 0.4; }
.spark { stroke: var(--color-monster-gold); stroke-width: 3; }
.thread { stroke: var(--shade); stroke-width: 1.8; }
.night .thread { stroke: var(--color-monster-silver); }
.speck { stroke: var(--color-monster-eye); stroke-width: 3; }
.meteor { stroke: var(--color-monster-eye); stroke-width: 1.6; opacity: 0.8; }
.moonground { fill: color-mix(in srgb, var(--color-monster-graphite) 70%, var(--color-monster-silver)); }
.crater { fill: var(--color-monster-tile); opacity: 0.35; }
.earth { fill: color-mix(in srgb, var(--color-monster-drop) 65%, var(--color-monster-tile)); }
.land { fill: var(--color-monster-green); }
.planet { fill: color-mix(in srgb, var(--color-monster-ginger) 60%, var(--color-monster-blond)); }
.ring { fill: none; stroke: var(--color-monster-blond); stroke-width: 3; }
.aurora-a { fill: var(--color-monster-mint); opacity: 0.45; }
.aurora-b { fill: var(--color-monster-violet); opacity: 0.45; }
</style>
