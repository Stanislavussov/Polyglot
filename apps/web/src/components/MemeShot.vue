<template>
  <!-- The learner's monster in a scene. What matters stands in the middle square: a pair of shots is cropped to it. -->
  <svg :class="['picture block size-full', `in-${shot.scene}`]" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <template v-if="shot.scene === 'night'">
      <rect x="34" y="8" width="34" height="40" rx="2" class="pane" /><circle cx="56" cy="20" r="6" class="paper" />
      <path d="M51 8v40M34 28h34" class="line thin" />
    </template>
    <template v-else-if="shot.scene === 'bed'">
      <rect x="30" y="16" width="100" height="70" rx="8" class="wood" /><rect x="42" y="44" width="76" height="36" rx="14" class="paper" />
      <template v-if="shot.face === 'sleep'"><text x="112" y="32" class="words" font-size="11">z</text><text x="121" y="19" class="words" font-size="15">z</text></template>
    </template>
    <template v-else-if="shot.scene === 'sofa'">
      <rect x="22" y="38" width="116" height="44" rx="12" class="clay" /><path d="M80 40v36" class="line faint" />
    </template>
    <template v-else-if="shot.scene === 'screen'">
      <circle cx="80" cy="66" r="54" class="glow cold" /><text x="124" y="18" class="words" font-size="11">4:07</text>
    </template>
    <template v-else-if="shot.scene === 'desk'">
      <circle cx="118" cy="22" r="11" class="paper" /><path d="M118 15v7l5 3" class="line ink thin" />
      <rect x="32" y="12" width="30" height="24" rx="2" class="paper dim" /><path d="M37 19h20M37 25h20M37 31h12" class="line ink faint" />
    </template>
    <template v-else-if="shot.scene === 'fridge'">
      <path d="M46 6h68L150 100H10z" class="glow" />
      <rect x="44" y="4" width="72" height="92" rx="5" class="paper dim" /><path d="M44 30h72M44 58h72" class="line ink faint" />
      <rect x="51" y="17" width="9" height="13" rx="2" class="clay" /><rect x="100" y="20" width="11" height="10" rx="2" class="sage" />
    </template>
    <template v-else-if="shot.scene === 'party'">
      <path d="M0 10q40 22 80 6t80-2" class="line thin" />
      <circle v-for="[x, y] in LAMPS" :key="x" :cx="x" :cy="y" r="3.500" class="gold" />
      <path d="M36 52l4 4M124 46l-4 5M28 74l5-2M133 70l-5-3M44 34l1 5M116 30l2 5" class="line" />
    </template>
    <template v-else-if="shot.scene === 'phone'"><circle cx="106" cy="74" r="44" class="glow cold" /></template>
    <template v-else-if="shot.scene === 'rain'">
      <rect x="18" y="8" width="124" height="74" rx="9" class="pane" />
      <circle cx="38" cy="58" r="6" class="gold faint" /><circle cx="126" cy="48" r="8" class="gold faint" /><circle cx="114" cy="68" r="5" class="clay" />
      <path d="M28 18l-4 12M48 14l-4 12M36 38l-4 12M110 16l-4 12M130 22l-4 12M122 58l-4 12M50 60l-4 12M100 34l-3 9" class="line thin faint" />
      <path d="M0 90h160" class="line faint" />
    </template>
    <template v-else-if="shot.scene === 'shop'">
      <path d="M20 14h120" class="line" />
      <path v-for="(tone, index) in ['clay', 'sage', 'sand', 'slate']" :key="tone" :class="tone" :transform="`translate(${[28, 46, 98, 116][index]} 14)`" d="M8 2l10 7-3 5-2-1v27H3V13l-2 1-3-5z" />
    </template>
    <template v-else-if="shot.scene === 'door'">
      <rect x="82" y="4" width="44" height="86" rx="2" class="wood" /><rect x="88" y="11" width="32" height="24" rx="1" class="pane" />
      <rect x="91" y="40" width="26" height="12" rx="2" class="paper" /><text x="104" y="46.500" class="words ink" font-size="8">PULL</text>
      <circle cx="88" cy="60" r="2.500" class="gold" />
    </template>
    <template v-else-if="shot.scene === 'sponge'">
      <path d="M108 0h20l24 90H84z" class="glow" />
      <path d="M118 28v-9M99 36l-6-6M137 36l6-6" class="line gold-line" />
      <rect x="104" y="62" width="28" height="34" class="paper dim" /><rect x="100" y="57" width="36" height="6" rx="1" class="paper" />
      <rect x="105" y="41" width="26" height="9" rx="2" class="sage" /><rect x="105" y="48" width="26" height="9" rx="2" class="gold" />
    </template>
    <template v-else-if="shot.scene === 'plant'">
      <path d="M118 70c0-18-2-28-12-34M118 70c1-14 5-22 15-24" class="line dead" />
      <path d="M106 36c-9-2-13 6-12 14 7-1 12-6 12-14zM133 46c7 1 8 9 5 15-5-3-7-9-5-15z" class="sand" />
      <path d="M103 68h30l-4 24h-22z" class="clay" /><path d="M95 91l6-3 5 3z" class="sand" />
    </template>
    <circle v-else cx="80" cy="54" r="42" class="glow" />

    <path v-if="FLOOR.has(shot.scene)" d="M0 90h160v10H0z" class="floor" />

    <svg :x="ASIDE.has(shot.scene) ? 34 : 53" :y="TUCKED.has(shot.scene) ? 24 : 32" width="54" height="58" viewBox="4 -4 56 60" class="overflow-visible text-primary" fill="currentColor">
      <MonsterBody :face="shot.face" />
    </svg>

    <template v-if="shot.scene === 'night' || shot.scene === 'bed'">
      <path d="M22 100V88q0-9 9-9h98q9 0 9 9v12z" class="slate" /><path d="M22 89q0-10 9-10h98q9 0 9 10z" class="paper dim" />
    </template>
    <template v-else-if="shot.scene === 'sofa'">
      <rect x="22" y="78" width="116" height="22" class="clay deep" /><rect x="14" y="58" width="20" height="42" rx="8" class="clay arm" /><rect x="126" y="58" width="20" height="42" rx="8" class="clay arm" />
    </template>
    <template v-else-if="shot.scene === 'screen'">
      <rect x="55" y="76" width="50" height="22" rx="3" class="note" /><circle cx="80" cy="87" r="2.500" class="light" /><path d="M46 99h68" class="line" />
    </template>
    <template v-else-if="shot.scene === 'desk'">
      <path d="M0 84h160v16H0z" class="wood" /><rect x="36" y="78" width="26" height="6" class="paper" /><rect x="38" y="72" width="26" height="6" class="paper dim" /><path d="M102 72h12v12h-12z" class="paper" /><path d="M114 75h4v6h-4" class="line thin" />
    </template>
    <template v-else-if="shot.scene === 'fridge' || shot.scene === 'pizza'">
      <template v-if="shot.scene === 'pizza'"><path d="M36 82h88v14H36z" class="paper" /><path d="M36 88h88" class="line ink faint" /></template>
      <g transform="translate(94 70) rotate(18)"><path d="M0 0h26L13 26z" class="gold" /><path d="M-1 0h28" class="line crust" /><circle cx="9" cy="7" r="2.500" class="pepper" /><circle cx="17" cy="7" r="2.500" class="pepper" /><circle cx="13" cy="15" r="2.500" class="pepper" /></g>
    </template>
    <template v-else-if="shot.scene === 'phone'">
      <rect x="96" y="56" width="26" height="42" rx="4" class="note" /><rect x="99" y="60" width="20" height="32" rx="1" class="paper" />
      <circle cx="105" cy="71" r="3" class="clay" /><circle cx="114" cy="71" r="3" class="sage" /><path d="M100 84q5-10 9.500 0 4.500-10 9 0v3H100z" class="slate" />
    </template>
    <template v-else-if="shot.scene === 'rain'">
      <path d="M57 62q0-29 23-29t23 29" class="line phones" /><rect x="52" y="58" width="9" height="15" rx="4" class="note" /><rect x="99" y="58" width="9" height="15" rx="4" class="note" />
    </template>
    <template v-else-if="shot.scene === 'coins'">
      <template v-for="[x, count] in PILES" :key="x"><g v-for="n in count" :key="n" :transform="`translate(${x} ${95 - n * 5})`"><rect x="-9" y="-2.500" width="18" height="5" rx="2" class="gold" /><path d="M-9 2.500h18" class="line ink faint" /></g></template>
    </template>
    <template v-else-if="shot.scene === 'empty'">
      <path d="M52 78h56v18q0 4-4 4H56q-4 0-4-4z" class="wood" /><path d="M52 78l8-7h40l8 7z" class="note" />
      <path d="M112 58c-6-8-13-5-9 0-6 1-3 7 9 0zM112 58c4-9 12-8 9-2 6 0 4 7-9 2z" class="paper" /><path d="M96 70q4-10 14-10" class="line thin dots" />
    </template>
    <template v-else-if="shot.scene === 'cup'">
      <g transform="translate(118 50) rotate(150)"><path d="M-11-10h22v16q0 6-6 6H-5q-6 0-6-6z" class="paper" /><path d="M11-6h5v9h-5" class="line paper-line" /></g>
      <path d="M124 72q3 5 0 7-3-2 0-7z" class="gold" />
    </template>
    <template v-else-if="shot.scene === 'tea'">
      <path d="M94 74h26v10q0 8-8 8h-10q-8 0-8-8z" class="paper" /><path d="M120 77h6v8h-7" class="line paper-line" /><path d="M102 68q-4-5 0-9t0-9M112 68q-4-5 0-9t0-9" class="line thin" />
    </template>
  </svg>
</template>

<script setup lang="ts">
import type { MemeScene, MemeShot } from "@polyglot/core/memes";
import MonsterBody from "./MonsterBody.vue";

defineProps<{ shot: MemeShot }>();

/** The monster stands beside the thing the scene is about, not in front of it. */
const ASIDE: ReadonlySet<MemeScene> = new Set(["door", "sponge", "plant"]);
/** Behind a blanket, a lid or a table: raised, so the face stays in sight. */
const TUCKED: ReadonlySet<MemeScene> = new Set(["bed", "night", "sofa", "desk", "screen", "empty", "phone"]);
const FLOOR: ReadonlySet<MemeScene> = new Set(["door", "sponge", "plant", "party", "shop", "coins", "pizza", "tea", "cup"]);
const LAMPS = [[18, 17], [40, 23], [62, 22], [84, 15], [106, 11], [128, 12], [148, 14]] as const;
const PILES = [[40, 4], [120, 6], [101, 2]] as const;
</script>

<style scoped src="../styles/picture.css"></style>
<style scoped>
.picture {
  --tone: var(--slate);
}
.in-plain,
.in-shop,
.in-door {
  --tone: color-mix(in srgb, var(--color-monster-mint) 28%, var(--color-monster-graphite));
}
.in-party,
.in-coins,
.in-tea {
  --tone: color-mix(in srgb, var(--color-kids-purple) 34%, var(--color-monster-graphite));
}
.in-sofa,
.in-plant,
.in-sponge {
  --tone: var(--sage);
}
.in-pizza,
.in-cup,
.in-desk,
.in-empty {
  --tone: color-mix(in srgb, var(--clay) 70%, var(--color-monster-graphite));
}

.words {
  font-family: var(--font-display);
  font-weight: 700;
  fill: var(--light);
  text-anchor: middle;
  dominant-baseline: central;
}
.words.ink {
  fill: var(--ink);
}

.line {
  fill: none;
  stroke: var(--light);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.line.ink {
  stroke: var(--ink);
}
.line.thin {
  stroke-width: 1.6;
}
.line.gold-line {
  stroke: var(--gold);
}
.line.paper-line {
  stroke: var(--paper);
}
.line.phones {
  stroke: var(--ink);
  stroke-width: 4;
}
.line.crust {
  stroke: var(--clay);
  stroke-width: 5;
}
.line.dead {
  stroke: color-mix(in srgb, var(--sand) 80%, var(--ink));
}
.line.dots {
  stroke-dasharray: 1 5;
}

.paper {
  fill: var(--paper);
}
.paper.dim {
  fill: color-mix(in srgb, var(--paper) 78%, var(--tone));
}
.light {
  fill: var(--light);
}
.note {
  fill: var(--ink);
}
.gold {
  fill: var(--gold);
}
.clay {
  fill: var(--clay);
}
.clay.arm {
  fill: color-mix(in srgb, var(--clay) 82%, var(--ink));
}
.clay.deep {
  fill: color-mix(in srgb, var(--clay) 64%, var(--ink));
}
.sage {
  fill: var(--sage);
}
.sand {
  fill: var(--sand);
}
.slate {
  fill: color-mix(in srgb, var(--color-kids-blue) 38%, var(--color-monster-graphite));
}
.pepper {
  fill: color-mix(in srgb, var(--color-monster-red) 70%, var(--ink));
}
.wood {
  fill: color-mix(in srgb, var(--color-monster-chestnut) 62%, var(--ink));
}
.pane {
  fill: color-mix(in srgb, var(--slate) 45%, var(--ink));
}
.floor {
  fill: color-mix(in srgb, var(--tone) 40%, var(--ink));
}
.glow {
  fill: color-mix(in srgb, var(--gold) 20%, transparent);
}
.glow.cold {
  fill: color-mix(in srgb, var(--color-kids-blue) 34%, transparent);
}
.faint {
  opacity: 0.4;
}
</style>
