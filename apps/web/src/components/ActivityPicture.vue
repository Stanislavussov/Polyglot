<template>
  <!-- A moment of a learning mode, the pair of GamePicture: muted tones, paper and one gold accent, no toys or
       emoji (owner, 2026-12-24: less bright, more grown-up).
       The words are in English for everyone: they are a drawing, and the title under it says the rest. -->
  <div :class="['picture relative aspect-video overflow-hidden', `of-${activity}`]" aria-hidden="true">
    <svg class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <template v-if="activity === 'pick'">
        <path d="M-10 40q90-50 180-10t170-20M-10 66q90-50 180-10t170-20M-10 92q90-50 180-10t170-20M-10 118q90-50 180-10t170-20M-10 144q90-50 180-10t170-20M-10 170q90-50 180-10t170-20" class="contour" />
        <rect x="78" y="44" width="176" height="96" rx="12" class="paper far" transform="rotate(8 160 92)" />
        <rect x="74" y="42" width="176" height="96" rx="12" class="paper mid" transform="rotate(2 160 92)" />
        <g transform="rotate(-4 160 92)">
          <rect x="70" y="40" width="176" height="96" rx="12" class="paper" />
          <text x="88" y="62" class="words soft" font-size="11">Travel</text>
          <text x="88" y="87" class="words ink" font-size="26">journey</text>
          <path d="M88 107h22" class="accent-line" />
          <text x="88" y="122" class="words soft" font-size="12">a long trip somewhere</text>
        </g>
      </template>

      <!-- "The elephant in the room", taken literally. -->
      <template v-else-if="activity === 'expressions'">
        <rect y="142" width="320" height="38" class="floor" />
        <rect x="24" y="28" width="56" height="68" rx="2" class="pane" /><path d="M52 28v68M24 60h56" class="frame" />
        <path d="M262 72l-40 70h92l-24-70z" class="light" />
        <path d="M276 72v68M264 141h24" class="stand" /><path d="M264 48h24l9 25h-42z" class="accent" />
        <image href="/kids/pictures/elephant.svg" x="84" y="14" width="146" height="146" class="elephant" />
        <path d="M14 122q0-10 10-10h50q10 0 10 10v26H14z" class="sofa" />
        <rect x="8" y="126" width="15" height="26" rx="6" class="sofa arm" /><rect x="75" y="126" width="15" height="26" rx="6" class="sofa arm" />
        <text x="302" y="162" class="words end light-ink" font-size="13">the elephant in the room</text>
      </template>

      <!-- Two halves of one joke, and the monster that lives them. -->
      <template v-else-if="activity === 'memes'">
        <rect x="40" y="14" width="240" height="152" rx="8" class="paper" />
        <text x="100" y="35" class="words middle ink" font-size="15">Payday</text><text x="220" y="35" class="words middle ink" font-size="15">3 days later</text>
        <rect x="50" y="52" width="106" height="104" rx="4" class="block sage" /><rect x="164" y="52" width="106" height="104" rx="4" class="near-city" />
        <svg x="70" y="72" width="66" height="71" viewBox="4 -4 56 60" class="overflow-visible text-primary" fill="currentColor"><MonsterBody face="happy" /></svg>
        <svg x="184" y="72" width="66" height="71" viewBox="4 -4 56 60" class="overflow-visible text-primary" fill="currentColor"><MonsterBody face="yuck" /></svg>
        <path d="M54 147h22M54 140h22M54 133h22M132 147h20M132 140h20" class="coins" />
      </template>

      <template v-else-if="activity === 'videos'">
        <circle cx="250" cy="42" r="14" class="moon" />
        <path d="M0 96h26V62h34v22h22V44h30v48h24V70h36v26h20V58h32v30h26V74h30v20h40v86H0z" class="far-city" />
        <path d="M0 122h38V92h30v26h44V84h28v40h52V98h36v22h34V90h26v30h32v60H0z" class="near-city" />
        <path :d="WINDOWS" class="windows" />
        <circle cx="160" cy="66" r="22" class="veil" /><path d="M154 55v22l18-11z" class="light-ink" />
        <text x="160" y="134" class="words middle light-ink" font-size="18">We'll <tspan class="accent">figure it out</tspan>, trust me</text>
        <path d="M24 160h272" class="track" /><path d="M24 160h112" class="track played" /><circle cx="136" cy="160" r="4.500" class="light-ink" />
      </template>

      <template v-else-if="activity === 'articles'">
        <g transform="rotate(-4 160 90)">
          <rect x="46" y="22" width="228" height="200" rx="3" class="paper" />
          <text x="64" y="48" class="words ink" font-size="15.500">The city that never sleeps</text>
          <path d="M64 66h192" class="rule" />
          <path d="M64 82h84M64 94h84M64 106h76M64 118h84M64 130h70M64 142h84M64 154h80M64 166h84" class="lines" />
          <text x="164" y="84" class="words ink" font-size="12">At dawn the</text>
          <text x="164" y="102" class="words ink" font-size="12">streets are still</text>
          <rect x="160" y="111" width="56" height="18" rx="2" class="marker" /><text x="164" y="120" class="words ink" font-size="12">bustling</text>
          <path d="M164 166h84" class="lines" />
        </g>
        <path d="M200 125l7 10h-14z" class="note" /><rect x="156" y="134" width="146" height="30" rx="8" class="note" />
        <text x="229" y="150" class="words middle light-ink" font-size="12.500">full of life and noise</text>
      </template>

      <!-- A line of time: what went on, and what cut into it. -->
      <template v-else-if="activity === 'rules'">
        <rect x="30" y="24" width="260" height="132" rx="12" class="paper" />
        <text x="50" y="54" class="words soft" font-size="15">I was crossing the road</text>
        <path d="M50 78h196" class="ruled" /><path d="M50 78h108" class="accent-line" />
        <circle cx="158" cy="78" r="6" class="note" /><path d="M158 84v20" class="ruled" />
        <text x="158" y="122" class="words middle ink" font-size="20">when a car stopped</text>
      </template>

      <template v-else-if="activity === 'grammar'">
        <g transform="rotate(-2 160 90)">
          <rect x="34" y="18" width="252" height="190" rx="4" class="paper" />
          <path d="M34 92h252M34 134h252M34 176h252" class="ruled" /><path d="M58 18v190" class="margin" />
          <text x="72" y="80" class="words ink" font-size="24">She go</text>
          <path d="M122 82q14-6 30 0" class="pen" /><path d="M129 62l7-9 7 9" class="pen" />
          <text x="136" y="41" class="words middle corrected" font-size="20">goes</text>
          <text x="162" y="80" class="words ink" font-size="24">to work</text>
          <text x="72" y="122" class="words ink" font-size="24">by bus every day.</text>
        </g>
      </template>

      <template v-else-if="activity === 'mentor'">
        <rect x="104" y="18" width="198" height="34" rx="16" class="veil" />
        <text x="203" y="36" class="words middle light-ink" font-size="14">“Make” or “do”?</text>
        <svg x="18" y="122" width="34" height="37" viewBox="4 -4 56 60" class="overflow-visible text-primary" fill="currentColor"><MonsterBody /></svg>
        <rect x="64" y="66" width="238" height="94" rx="16" class="paper" />
        <path d="M183 82v62" class="ruled" />
        <text x="82" y="88" class="words ink" font-size="19">make</text><text x="201" y="88" class="words ink" font-size="19">do</text>
        <path d="M82 103h18M201 103h18" class="accent-line" />
        <text x="82" y="119" class="words soft" font-size="13">a decision</text><text x="201" y="119" class="words soft" font-size="13">the dishes</text>
        <text x="82" y="138" class="words soft" font-size="13">a mistake</text><text x="201" y="138" class="words soft" font-size="13">your best</text>
      </template>

      <template v-else-if="activity === 'mistakes'">
        <g v-for="(row, index) in FIXES" :key="row.start" :transform="`translate(32 ${20 + index * 50})`">
          <rect width="256" height="40" rx="10" :class="row.fixed ? 'paper' : 'veil'" />
          <circle cx="22" cy="20" r="9" :class="row.fixed ? 'done' : 'open'" />
          <path v-if="row.fixed" d="M17.500 20l3.500 4 6-7" class="check" />
          <text x="44" y="21" :class="['words', row.fixed ? 'ink' : 'light-ink']" font-size="16">
            {{ row.start }} <tspan :class="row.fixed ? 'crossed' : 'doubt'">{{ row.wrong }}</tspan> {{ row.right }} {{ row.end }}
          </text>
        </g>
      </template>

      <template v-else-if="activity === 'kids'">
        <rect y="140" width="320" height="40" class="floor" />
        <g v-for="block in BLOCKS" :key="block.letter" :transform="block.at">
          <rect x="-28" y="-28" width="56" height="56" rx="5" :class="['block', block.tone]" />
          <rect x="-21" y="-21" width="42" height="42" rx="3" class="inset" />
          <text y="1" class="words middle light-ink" font-size="30">{{ block.letter }}</text>
        </g>
        <path d="M216 132h72v8h-72z" class="block clay" /><path d="M222 122h62v10h-62z" class="block sage" /><path d="M218 113h58v9h-58z" class="block sand" />
      </template>

      <!-- A lesson on a call, and the talk with the tutor, which is a call too. -->
      <template v-else>
        <g v-for="person in CALL" :key="person.at" :transform="`translate(${person.at} 16)`">
          <svg width="138" height="108" viewBox="0 0 138 108">
            <rect width="138" height="108" rx="10" :class="['wall', person.look]" />
            <path d="M22 118q0-38 47-38t47 38z" :class="['shirt', person.look]" />
            <path v-if="person.look === 'teacher'" d="M44 48q0-30 25-30t25 30v26q-8 8-50 0z" class="hair" />
            <path d="M60 66h18v16q-9 9-18 0z" class="skin shade" /><ellipse cx="69" cy="49" rx="17" ry="21" class="skin" />
            <path :d="person.hair" class="hair" />
          </svg>
        </g>
        <rect x="26" y="134" width="268" height="30" rx="8" class="paper" />
        <text x="160" y="150" class="words middle ink" font-size="14">I look forward to <tspan class="crossed">see</tspan> seeing you</text>
        <rect x="256" y="21" width="43" height="16" rx="8" class="note" /><circle cx="264" cy="29" r="2.500" class="recording" />
        <text x="282" y="30" class="words middle light-ink" font-size="10">24:10</text>
      </template>
    </svg>
  </div>
</template>

<script setup lang="ts">
import type { ActivityPage } from "../lib/learn-modes";
import MonsterBody from "./MonsterBody.vue";

defineProps<{ activity: ActivityPage }>();

const WINDOWS = "M46 102h5M56 110h5M120 94h5M128 106h5M212 104h5M270 100h5M278 110h5M92 56h5M100 70h5M36 72h5M218 70h5";

const FIXES = [
  { start: "It depends", wrong: "of", right: "on", end: "you", fixed: true },
  { start: "I", wrong: "am agree", right: "agree", end: "", fixed: true },
  { start: "We", wrong: "was", right: "", end: "late again", fixed: false },
];

const BLOCKS = [
  { letter: "A", tone: "clay", at: "translate(82 112)" },
  { letter: "B", tone: "sage", at: "translate(144 112)" },
  { letter: "C", tone: "sand", at: "translate(116 56) rotate(-6)" },
];

const CALL = [
  { look: "teacher", at: 16, hair: "M50 46q0-26 21-26 19 0 18 26-20-2-25-14-4 10-14 14z" },
  { look: "learner", at: 166, hair: "M51 46q-4-28 19-28 21 0 17 28-3-12-9-15-14 4-24 2-2 5-3 13z" },
];
</script>

<style scoped src="../styles/picture.css"></style>
<style scoped>
.of-rules,
.of-pick {
  --tone: color-mix(in srgb, var(--color-kids-purple) 28%, var(--color-monster-graphite));
}
.of-expressions {
  --tone: color-mix(in srgb, var(--color-monster-mint) 22%, var(--color-monster-graphite));
}
.of-memes {
  --tone: color-mix(in srgb, var(--color-monster-mint) 26%, var(--color-monster-graphite));
}
.of-videos,
.of-articles {
  --tone: var(--slate);
}
.of-grammar {
  --tone: var(--clay);
}
.of-mentor {
  --tone: color-mix(in srgb, var(--color-kids-blue) 40%, var(--color-monster-graphite));
}
.of-mistakes {
  --tone: color-mix(in srgb, var(--color-monster-red) 38%, var(--color-monster-graphite));
}
.of-kids {
  --tone: color-mix(in srgb, var(--color-monster-mint) 30%, var(--color-monster-graphite));
}
.of-lesson,
.of-talk {
  --tone: var(--sage);
}

.words {
  font-family: var(--font-display);
  font-weight: 700;
  dominant-baseline: central;
}
.middle {
  text-anchor: middle;
}
.end {
  text-anchor: end;
}
.ink {
  fill: var(--ink);
}
.soft {
  fill: color-mix(in srgb, var(--ink) 70%, var(--paper));
  font-weight: 600;
}
.light-ink {
  fill: var(--light);
}
.accent {
  fill: var(--gold);
}
.corrected {
  fill: var(--color-monster-red);
}
.crossed {
  text-decoration: line-through;
  opacity: 0.5;
}
.doubt {
  text-decoration: underline wavy var(--gold);
}

.paper {
  fill: var(--paper);
}
.paper.mid {
  fill: color-mix(in srgb, var(--paper) 72%, var(--tone));
}
.paper.far {
  fill: color-mix(in srgb, var(--paper) 45%, var(--tone));
}
.note {
  fill: var(--ink);
}
.veil {
  fill: color-mix(in srgb, var(--light) 18%, transparent);
}
.marker {
  fill: color-mix(in srgb, var(--gold) 75%, transparent);
}

.contour,
.accent-line,
.frame,
.stand,
.rule,
.lines,
.ruled,
.margin,
.pen,
.track,
.check,
.open,
.windows,
.inset {
  fill: none;
  stroke: var(--light);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.coins {
  stroke: var(--gold);
  stroke-width: 5;
  stroke-linecap: round;
}
.contour {
  stroke-width: 1;
  opacity: 0.14;
}
.accent-line {
  stroke: color-mix(in srgb, var(--gold) 80%, var(--ink));
}
.rule {
  stroke: var(--ink);
  stroke-width: 1.5;
}
.lines {
  stroke: color-mix(in srgb, var(--ink) 16%, transparent);
  stroke-width: 3;
}
.ruled {
  stroke: color-mix(in srgb, var(--ink) 14%, transparent);
  stroke-width: 1;
}
.margin {
  stroke: color-mix(in srgb, var(--color-monster-red) 40%, transparent);
  stroke-width: 1;
}
.pen {
  stroke: var(--color-monster-red);
  stroke-width: 2.5;
}

.floor {
  fill: color-mix(in srgb, var(--color-monster-chestnut) 45%, var(--ink));
}
.pane {
  fill: color-mix(in srgb, var(--slate) 45%, var(--ink));
}
.frame {
  opacity: 0.65;
}
.stand {
  stroke: var(--ink);
  stroke-width: 3;
}
.light {
  fill: color-mix(in srgb, var(--gold) 14%, transparent);
}
.elephant {
  filter: brightness(0.86);
}
.sofa {
  fill: var(--clay);
}
.sofa.arm {
  fill: color-mix(in srgb, var(--clay) 78%, var(--ink));
}

.moon {
  fill: var(--paper);
}
.far-city {
  fill: color-mix(in srgb, var(--slate) 52%, var(--ink));
}
.near-city {
  fill: color-mix(in srgb, var(--slate) 24%, var(--ink));
}
.windows {
  stroke: var(--gold);
  stroke-width: 3;
  stroke-linecap: butt;
  opacity: 0.7;
}
.track {
  stroke-width: 3;
  opacity: 0.3;
}
.track.played {
  opacity: 1;
}

.done {
  fill: var(--sage);
}
.open {
  opacity: 0.8;
}

.block.clay {
  fill: var(--clay);
}
.block.sage {
  fill: var(--sage);
}
.block.sand {
  fill: var(--sand);
}
.inset {
  stroke-width: 1.5;
  opacity: 0.35;
}

.wall.teacher {
  fill: color-mix(in srgb, var(--paper) 62%, var(--sand));
}
.wall.learner {
  fill: color-mix(in srgb, var(--paper) 45%, var(--slate));
}
.shirt.teacher {
  fill: color-mix(in srgb, var(--sage) 70%, var(--ink));
}
.shirt.learner {
  fill: color-mix(in srgb, var(--slate) 55%, var(--ink));
}
.skin {
  fill: color-mix(in srgb, var(--color-monster-chestnut) 28%, var(--color-monster-blond));
}
.skin.shade {
  fill: color-mix(in srgb, var(--color-monster-chestnut) 42%, var(--color-monster-blond));
}
.hair {
  fill: color-mix(in srgb, var(--color-monster-chestnut) 40%, var(--ink));
}
.recording {
  fill: var(--color-monster-red);
}
</style>
