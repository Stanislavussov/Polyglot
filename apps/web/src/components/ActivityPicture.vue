<template>
  <!-- A moment of a learning mode, the pair of GamePicture: deep colours, words first, the learner's own monster in it.
       The words are in English for everyone: they are a drawing, and the title under it says the rest. -->
  <div :class="['picture relative aspect-video overflow-hidden', `of-${activity}`]" aria-hidden="true">
    <svg class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <template v-if="activity === 'pick'">
        <circle cx="160" cy="112" r="62" class="low-sun" /><path d="M0 112h320v68H0z" class="sea" />
        <path d="M18 62Q130-22 284 34" class="route" />
        <image href="/kids/pictures/plane.svg" x="272" y="20" width="34" height="34" />
        <g v-for="card in PICKS" :key="card.word" :transform="card.at">
          <rect x="-48" y="-40" width="96" height="86" rx="14" :fill="card.color" />
          <image :href="`/kids/pictures/${card.picture}.svg`" x="-19" y="-30" width="38" height="38" />
          <text y="29" class="words middle ink" font-size="16">{{ card.word }}</text>
        </g>
      </template>

      <!-- "The elephant in the room", taken literally. -->
      <template v-else-if="activity === 'expressions'">
        <rect y="146" width="320" height="34" class="floor" />
        <rect x="22" y="26" width="66" height="74" rx="4" class="night" />
        <circle cx="68" cy="46" r="8" class="yellow" />
        <path d="M55 26v74M22 63h66" class="frame" />
        <path d="M262 74l-34 72h84l-18-72z" class="light" />
        <path d="M278 74v72M264 148h28" class="stand" />
        <path d="M264 48h28l10 28h-48z" class="yellow" />
        <image href="/kids/pictures/elephant.svg" x="82" y="14" width="152" height="152" />
        <path d="M14 122q0-12 12-12h50q12 0 12 12v30H14z" class="sofa" />
        <rect x="6" y="126" width="18" height="32" rx="8" class="sofa arm" /><rect x="78" y="126" width="18" height="32" rx="8" class="sofa arm" />
        <text x="306" y="164" class="words end white" font-size="14">the elephant in the room</text>
      </template>

      <template v-else-if="activity === 'videos'">
        <circle cx="244" cy="46" r="20" class="yellow" />
        <path d="M0 96h26V62h34v22h22V44h30v48h24V70h36v26h20V58h32v30h26V74h30v20h40v86H0z" class="far-city" />
        <path d="M0 122h38V92h30v26h44V84h28v40h52V98h36v22h34V90h26v30h32v60H0z" class="near-city" />
        <path :d="WINDOWS" class="windows" />
        <circle cx="160" cy="70" r="26" class="white" /><path d="M152 57v26l22-13z" class="ink" />
        <rect x="46" y="112" width="228" height="34" rx="10" class="subtitle" />
        <text x="160" y="130" class="words middle white" font-size="17">We'll <tspan class="yellow">figure it out</tspan>, trust me</text>
        <rect x="18" y="160" width="284" height="5" rx="2.500" class="glass" /><rect x="18" y="160" width="124" height="5" rx="2.500" class="red" />
        <circle cx="142" cy="162.500" r="6" class="red" />
      </template>

      <template v-else-if="activity === 'articles'">
        <g transform="rotate(-6 160 90)">
          <rect x="40" y="22" width="236" height="200" rx="6" class="paper" />
          <text x="58" y="48" class="words ink" font-size="16" font-weight="800">The city that never sleeps</text>
          <path d="M58 66h200" class="rule" />
          <image href="/kids/pictures/ferris-wheel.svg" x="60" y="78" width="70" height="70" />
          <text x="144" y="86" class="words ink" font-size="13">At dawn the streets</text>
          <rect x="199" y="96" width="62" height="20" rx="4" class="yellow" />
          <text x="144" y="106" class="words ink" font-size="13">are still <tspan x="204" font-weight="800">bustling</tspan></text>
          <path d="M146 128h98M146 142h80M60 160h196M60 174h180" class="lines" />
        </g>
        <path d="M234 108l9 16h-18z" class="note" /><rect x="152" y="122" width="150" height="40" rx="14" class="note" />
        <text x="227" y="142" class="words middle white" font-size="14">full of life and noise</text>
      </template>

      <template v-else-if="activity === 'grammar'">
        <path d="M0 45h320M0 95h320M0 145h320" class="ruled" />
        <text x="28" y="78" class="words white" font-size="29">She <tspan class="wrong">go</tspan></text>
        <path d="M89 81q16-7 34 0" class="strike" />
        <text x="134" y="78" class="words white" font-size="29">to work</text>
        <rect x="67" y="20" width="74" height="34" rx="12" class="green" /><path d="M104 62l-8-9h16z" class="green" />
        <text x="104" y="38" class="words middle ink" font-size="21">goes</text>
        <text x="28" y="128" class="words white" font-size="29">by bus every day.</text>
        <image href="/kids/pictures/pencil.svg" x="264" y="102" width="50" height="52" />
      </template>

      <template v-else-if="activity === 'mentor'">
        <rect x="58" y="18" width="244" height="38" rx="18" class="glass" />
        <text x="180" y="38" class="words middle white" font-size="15">“Make” or “do”: which one?</text>
        <rect x="124" y="68" width="178" height="66" rx="18" class="white" />
        <text x="142" y="89" class="words ink" font-size="16"><tspan class="blue">make</tspan> a cake,</text>
        <text x="142" y="113" class="words ink" font-size="16">but <tspan class="purple">do</tspan> the dishes</text>
        <rect y="154" width="320" height="26" class="desk" />
        <svg x="28" y="66" width="78" height="82" viewBox="4 -4 56 60" class="overflow-visible text-primary" fill="currentColor"><MonsterBody face="smile" /></svg>
        <rect x="14" y="154" width="106" height="10" rx="3" class="red" /><rect x="22" y="144" width="92" height="10" rx="3" class="yellow" />
      </template>

      <template v-else-if="activity === 'mistakes'">
        <g transform="rotate(-5 160 90)">
          <g v-for="(row, index) in FIXES" :key="row.start" :transform="`translate(${row.x} ${10 + index * 56})`">
            <rect width="262" height="46" rx="16" :class="row.fixed ? 'white' : 'glass'" />
            <circle cx="26" cy="23" r="12" :class="row.fixed ? 'green' : 'open'" />
            <path v-if="row.fixed" d="M20 23l4.500 5 8-9" class="check" />
            <text x="50" y="24" :class="['words', row.fixed ? 'ink' : 'white']" font-size="17">
              {{ row.start }} <tspan :class="row.fixed ? 'crossed' : 'doubt'">{{ row.wrong }}</tspan> <tspan font-weight="800">{{ row.right }}</tspan> {{ row.end }}
            </text>
          </g>
        </g>
      </template>

      <template v-else-if="activity === 'kids'">
        <image href="/kids/pictures/sun.svg" x="252" y="8" width="54" height="54" />
        <image href="/kids/pictures/rainbow.svg" x="-4" y="26" width="130" height="130" />
        <path d="M0 128q80-36 170-8t150-14v74H0z" class="hill" /><path d="M0 154q110-24 320-2v28H0z" class="meadow" />
        <g v-for="block in BLOCKS" :key="block.letter" :transform="block.at">
          <rect x="-27" y="-27" width="54" height="54" rx="10" :fill="block.color" />
          <text y="2" class="words middle white" font-size="36" font-weight="800">{{ block.letter }}</text>
        </g>
        <image href="/kids/pictures/balloon.svg" x="196" y="14" width="44" height="44" />
        <image href="/kids/pictures/giraffe.svg" x="236" y="78" width="76" height="76" />
        <image href="/kids/pictures/apple.svg" x="28" y="130" width="34" height="34" />
      </template>

      <!-- A lesson on a call, and the talk with the tutor, which is a call too. -->
      <template v-else>
        <rect x="16" y="16" width="178" height="116" rx="14" class="wall" />
        <rect x="30" y="28" width="46" height="60" rx="3" class="shelf" /><path d="M36 54V36M43 54V33M50 54V38M60 54l5-18M36 84V66M46 84V63M54 84V68M64 84V64" class="books" />
        <path d="M62 132q2-34 43-34t43 34z" class="shirt" /><rect x="96" y="84" width="18" height="22" rx="8" class="skin shade" />
        <path d="M78 66q0-32 27-32t27 32v26q-10 8-54 0z" class="hair" /><ellipse cx="105" cy="69" rx="19" ry="23" class="skin" />
        <path d="M85 64q2-22 22-22t18 22q-22 0-26-12-4 10-14 12z" class="hair" />
        <circle cx="97" cy="70" r="6" class="glasses" /><circle cx="114" cy="70" r="6" class="glasses" /><path d="M103 70h5M99 82q6 5 13 0" class="glasses" />
        <rect x="204" y="16" width="100" height="116" rx="14" class="yours" />
        <svg x="222" y="46" width="64" height="70" viewBox="4 -4 56 60" class="overflow-visible text-primary" fill="currentColor"><MonsterBody face="smile" /></svg>
        <rect x="26" y="142" width="268" height="28" rx="14" class="white" />
        <text x="160" y="157" class="words middle ink" font-size="14">I look forward to <tspan class="crossed">see</tspan> <tspan font-weight="800">seeing</tspan> you</text>
        <rect x="236" y="22" width="62" height="20" rx="10" class="subtitle" /><circle cx="248" cy="32" r="4" class="red" />
        <text x="275" y="33" class="words middle white" font-size="12">24:10</text>
      </template>
    </svg>
  </div>
</template>

<script setup lang="ts">
import type { ActivityPage } from "../lib/learn-modes";
import MonsterBody from "./MonsterBody.vue";

defineProps<{ activity: ActivityPage }>();

const PICKS = [
  { word: "luggage", picture: "bag", color: "var(--color-candy-green)", at: "translate(58 118) rotate(-8)" },
  { word: "shore", picture: "palm-tree", color: "var(--color-candy-red)", at: "translate(262 118) rotate(8)" },
  { word: "journey", picture: "compass", color: "var(--color-candy-yellow)", at: "translate(160 106)" },
];

const WINDOWS = "M46 102h6M56 110h6M120 94h6M128 106h6M200 108h6M212 104h6M270 100h6M278 110h6M12 132h6M302 132h6M92 56h6M100 70h6M36 72h6M218 70h6";

const FIXES = [
  { start: "It depends", wrong: "of", right: "on", end: "you", fixed: true, x: 18 },
  { start: "I", wrong: "am agree", right: "agree", end: "", fixed: true, x: 40 },
  { start: "We", wrong: "was", right: "", end: "late again", fixed: false, x: 24 },
];

const BLOCKS = [
  { letter: "A", color: "var(--color-kids-red)", at: "translate(108 134) rotate(-4)" },
  { letter: "B", color: "var(--color-kids-blue)", at: "translate(168 132) rotate(3)" },
  { letter: "C", color: "var(--color-kids-purple)", at: "translate(140 77) rotate(-7)" },
];
</script>

<style scoped src="../styles/picture.css"></style>
<style scoped>
/* The same in both themes, like the pictures of the games beside them. */
.picture {
  --white: var(--color-monster-eye);
  --ink: var(--color-candy-ink);
  --yellow: var(--color-candy-yellow);
}
.of-pick {
  background: linear-gradient(160deg, color-mix(in srgb, var(--color-kids-purple) 55%, var(--ink)), color-mix(in srgb, var(--color-kids-pink) 65%, var(--color-kids-purple)));
}
.of-expressions {
  background: color-mix(in srgb, var(--color-monster-mint) 38%, var(--color-monster-tile));
}
.of-videos {
  background: linear-gradient(color-mix(in srgb, var(--color-kids-purple) 45%, var(--ink)), color-mix(in srgb, var(--color-candy-red) 85%, var(--color-kids-purple)) 65%);
}
.of-articles {
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-kids-blue) 80%, var(--ink)), color-mix(in srgb, var(--color-monster-mint) 55%, var(--color-kids-blue)));
}
.of-grammar {
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-kids-blue) 40%, var(--ink)), color-mix(in srgb, var(--color-kids-blue) 70%, var(--ink)));
}
.of-mentor {
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-kids-purple) 45%, var(--ink)), color-mix(in srgb, var(--color-kids-purple) 85%, var(--ink)));
}
.of-mistakes {
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-kids-red) 45%, var(--ink)), color-mix(in srgb, var(--color-monster-ginger) 80%, var(--ink)));
}
.of-kids {
  background: linear-gradient(color-mix(in srgb, var(--color-kids-blue) 65%, var(--white)), color-mix(in srgb, var(--color-kids-blue) 25%, var(--white)));
}
.of-lesson,
.of-talk {
  background: color-mix(in srgb, var(--color-kids-green) 32%, var(--ink));
}

.words {
  font-family: var(--font-display);
  dominant-baseline: central;
}
.words:not([font-weight]) {
  font-weight: 700;
}
.middle {
  text-anchor: middle;
}
.end {
  text-anchor: end;
}
.white {
  fill: var(--white);
}
.ink {
  fill: var(--ink);
}
.yellow {
  fill: var(--yellow);
}
.green {
  fill: var(--color-candy-green);
}
.red {
  fill: var(--color-kids-red);
}
.blue {
  fill: var(--color-kids-blue);
}
.purple {
  fill: var(--color-kids-purple);
}
.glass {
  fill: color-mix(in srgb, var(--white) 20%, transparent);
}
.wrong {
  fill: var(--color-candy-red);
}
.crossed {
  text-decoration: line-through;
  opacity: 0.6;
}
.doubt {
  text-decoration: underline wavy var(--yellow);
}
.subtitle {
  fill: color-mix(in srgb, var(--ink) 82%, transparent);
}

.route,
.frame,
.stand,
.rule,
.lines,
.ruled,
.strike,
.check,
.windows,
.books,
.glasses {
  fill: none;
  stroke: var(--white);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.route {
  stroke-dasharray: 1 8;
  stroke-width: 3;
}

.low-sun {
  fill: color-mix(in srgb, var(--color-candy-red) 70%, var(--yellow));
}
.sea {
  fill: color-mix(in srgb, var(--color-kids-purple) 50%, var(--ink));
}

.floor {
  fill: color-mix(in srgb, var(--color-monster-chestnut) 75%, var(--ink));
}
.night {
  fill: color-mix(in srgb, var(--color-kids-blue) 35%, var(--ink));
}
.frame {
  stroke-width: 4;
}
.stand {
  stroke: var(--ink);
  stroke-width: 4;
}
.light {
  fill: color-mix(in srgb, var(--yellow) 18%, transparent);
}
.sofa {
  fill: var(--color-monster-ginger);
}
.sofa.arm {
  fill: color-mix(in srgb, var(--color-monster-ginger) 80%, var(--ink));
}

.far-city {
  fill: color-mix(in srgb, var(--color-kids-purple) 55%, var(--ink));
}
.near-city {
  fill: color-mix(in srgb, var(--color-kids-purple) 22%, var(--ink));
}
.windows {
  stroke: var(--yellow);
  stroke-width: 4;
  stroke-linecap: butt;
}

.paper {
  fill: color-mix(in srgb, var(--color-monster-blond) 18%, var(--white));
}
.rule {
  stroke: var(--ink);
}
.lines {
  stroke: color-mix(in srgb, var(--ink) 22%, transparent);
  stroke-width: 4;
}
.note {
  fill: var(--ink);
}

.ruled {
  stroke: color-mix(in srgb, var(--white) 16%, transparent);
  stroke-width: 1;
}
.strike {
  stroke: var(--color-kids-red);
  stroke-width: 4;
}

.desk {
  fill: color-mix(in srgb, var(--color-monster-chestnut) 70%, var(--ink));
}
.open {
  fill: none;
  stroke: var(--white);
  stroke-width: 2.5;
}
.check {
  stroke: var(--ink);
  stroke-width: 3;
}

.hill {
  fill: color-mix(in srgb, var(--color-kids-green) 75%, var(--yellow));
}
.meadow {
  fill: var(--color-kids-green);
}

.wall {
  fill: color-mix(in srgb, var(--color-monster-blond) 75%, var(--color-monster-ginger));
}
.shelf {
  fill: var(--color-monster-chestnut);
}
.books {
  stroke: var(--color-monster-mint);
  stroke-width: 5;
  stroke-linecap: butt;
}
.shirt {
  fill: var(--color-kids-green);
}
.skin {
  fill: color-mix(in srgb, var(--color-monster-ginger) 30%, var(--color-monster-blond));
}
.skin.shade {
  fill: color-mix(in srgb, var(--color-monster-ginger) 50%, var(--color-monster-blond));
}
.hair {
  fill: color-mix(in srgb, var(--color-monster-chestnut) 70%, var(--ink));
}
.glasses {
  stroke: var(--ink);
}
.yours {
  fill: color-mix(in srgb, var(--color-kids-green) 55%, var(--ink));
}
</style>
