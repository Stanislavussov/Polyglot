<template>
  <!-- A moment of a game, made of the game's own parts, so the picture follows the game and the learner's own monster.
       Muted tones and words first, no toys: the learners are grown-ups (owner, 2026-12-24).
       The words are in English for everyone: they are a drawing, and the title under it says the rest. -->
  <div :class="['picture relative aspect-video overflow-hidden', `of-${game}`]" aria-hidden="true">
    <svg v-if="game === 'snake'" class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <defs>
        <linearGradient :id="paint" gradientUnits="userSpaceOnUse" x1="72" y1="72" x2="264" y2="168">
          <stop offset="0" stop-color="var(--snake-tail)" />
          <stop offset="1" stop-color="var(--snake-head)" />
        </linearGradient>
      </defs>
      <g transform="translate(160 90) rotate(-9) translate(-192 -120)">
        <template v-for="(row, y) in LETTERS" :key="y">
          <g v-for="(letter, x) in row" :key="x">
            <rect v-if="!onSnake(x, y)" :x="x * 48 + 3" :y="y * 48 + 3" width="42" height="42" rx="10" class="tile" />
            <text v-if="!onSnake(x, y)" :x="x * 48 + 24" :y="y * 48 + 25" class="letter">{{ letter }}</text>
          </g>
        </template>
        <polyline :points="SNAKE.map(([x, y]) => `${x * 48 + 24},${y * 48 + 24}`).join(' ')" class="body" :stroke="`url(#${paint})`" />
        <text v-for="[x, y] in SNAKE" :key="`${x}-${y}`" :x="x * 48 + 24" :y="y * 48 + 25" class="letter on-snake">{{ LETTERS[y]?.[x] }}</text>
      </g>
    </svg>

    <template v-else-if="game === 'feed'">
      <FeedScene />
      <div class="absolute bottom-[5%] left-1/2 h-[38%] -translate-x-1/2"><FeedMonster mood="smile" /></div>
      <span v-for="sweet in SWEETS" :key="sweet.word" class="sweet absolute w-max text-xl font-bold" :style="{ '--candy': `var(--color-candy-${sweet.color})`, left: sweet.left, top: sweet.top, rotate: sweet.turn }">
        <span class="pill"><span class="px-4">{{ sweet.word }}</span></span>
      </span>
    </template>

    <svg v-else-if="game === 'explain'" class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <rect x="92" y="28" width="204" height="58" rx="18" class="told" />
      <text x="110" y="49" class="telling">You open it when it rains</text>
      <text x="110" y="68" class="telling">and forget it on the bus.</text>
      <svg x="22" y="98" width="52" height="56" viewBox="4 -4 56 60" class="overflow-visible text-primary" fill="currentColor"><MonsterBody /></svg>
      <rect x="88" y="106" width="136" height="44" rx="18" class="guess" />
      <text x="106" y="129" class="telling guessed">An umbrella!</text>
    </svg>

    <svg v-else-if="game === 'lock'" class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <text x="20" y="58" class="telling">It was not a child.</text>
      <text x="20" y="90" class="telling">You can eat it.</text>
      <text x="20" y="122" class="telling">Flowers grow there.</text>
      <path d="M207 64V46a32 32 0 0 1 64 0v18" class="shackle" />
      <rect x="172" y="60" width="134" height="106" rx="18" class="steel" />
      <g v-for="(word, i) in ['grandfather', 'cake', '?']" :key="word">
        <rect x="182" :y="69 + i * 31" width="114" height="26" rx="8" :class="i < 2 ? 'set' : 'drum'" />
        <text x="239" :y="82 + i * 31" :class="['telling middle', { guessed: i < 2 }]">{{ word }}</text>
      </g>
    </svg>

    <svg v-else-if="game === 'radio'" class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <rect x="34" y="34" width="252" height="118" rx="20" class="steel" />
      <rect x="48" y="48" width="224" height="44" rx="10" class="drum" />
      <path v-for="i in 15" :key="i" :d="`M${46 + i * 14} 82V${i % 4 === 0 ? 60 : 70}`" class="notch" />
      <path d="M176 53V87" class="needle" />
      <text x="50" y="121" class="telling">The </text>
      <text x="80" y="121" class="telling faint">s · · p</text>
      <text x="126" y="121" class="telling">is too hot.</text>
      <circle cx="248" cy="121" r="22" class="drum" />
      <circle cx="248" cy="121" r="16" class="knob" />
      <path d="M248 109V117" class="grip" />
    </svg>

    <img v-else :src="`/games/${game}.webp`" alt="" width="880" height="495" class="photo absolute inset-0 size-full object-cover" />
  </div>
</template>

<script setup lang="ts">
import { useId } from "vue";
import type { GamePage } from "../lib/learn-modes";
import FeedMonster from "./FeedMonster.vue";
import FeedScene from "./FeedScene.vue";
import MonsterBody from "./MonsterBody.vue";

defineProps<{ game: GamePage }>();
const paint = useId();

// Wider and taller than the picture: the board runs off every edge of it.
const LETTERS = ["KAEWPLUD", "BJOUITHG", "RCARNVEF", "OYLHEYSN", "DIUGNABK"];
const SNAKE = [
  [1, 1],
  [2, 1],
  [3, 1],
  [3, 2],
  [4, 2],
  [4, 3],
  [5, 3],
] as const;
const onSnake = (x: number, y: number): boolean => SNAKE.some(([a, b]) => a === x && b === y);

const SWEETS = [
  { word: "cat", color: "yellow", left: "5%", top: "14%", turn: "-5deg" },
  { word: "Katze", color: "green", left: "34%", top: "8%", turn: "2deg" },
  { word: "gato", color: "red", left: "66%", top: "18%", turn: "5deg" },
];
</script>

<style scoped src="../styles/sweet.css"></style>
<style scoped src="../styles/picture.css"></style>
<style scoped>
.of-snake {
  --tone: color-mix(in srgb, var(--color-kids-purple) 28%, var(--color-monster-graphite));
  --snake-tail: color-mix(in srgb, var(--color-kids-blue) 45%, var(--color-monster-graphite));
  --snake-head: color-mix(in srgb, var(--color-monster-green) 60%, var(--color-monster-graphite));
}
/* A frame of the game, which stays bright in play. */
.photo {
  filter: saturate(0.55) brightness(0.88);
}
.tile {
  fill: color-mix(in srgb, var(--color-monster-eye) 12%, transparent);
}
.letter {
  fill: color-mix(in srgb, var(--color-monster-eye) 72%, transparent);
  font: 700 22px var(--font-display);
  text-anchor: middle;
  dominant-baseline: central;
}
.body {
  fill: none;
  stroke-width: 42;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.letter.on-snake {
  fill: var(--color-monster-eye);
}
/* A sweet has the game's fixed size, and three of them do not fit a tablet's narrow tile. */
.of-feed {
  container-type: inline-size;
}
.sweet {
  transform-origin: top left;
}
@container (max-width: 400px) {
  .sweet {
    scale: 0.75;
  }
}
@container (max-width: 270px) {
  .sweet {
    scale: 0.55;
  }
}
/* The game's own scene at dusk: its everyday greys are for play. */
.of-feed {
  --dusk: color-mix(in srgb, var(--slate) 60%, var(--ink));
  --color-scene-sky-top: color-mix(in srgb, var(--color-kids-purple) 14%, var(--dusk));
  --color-scene-sky-low: color-mix(in srgb, var(--clay) 65%, var(--slate));
  --color-scene-star: color-mix(in srgb, var(--light) 60%, transparent);
  --color-scene-far: color-mix(in srgb, var(--color-kids-purple) 22%, var(--slate));
  --color-scene-mid: color-mix(in srgb, var(--color-kids-purple) 12%, var(--dusk));
  --color-scene-near: color-mix(in srgb, var(--dusk) 65%, var(--ink));
  --color-scene-tree: color-mix(in srgb, var(--dusk) 40%, var(--ink));
  --color-candy-yellow: var(--gold);
  --color-candy-green: color-mix(in srgb, var(--color-monster-green) 38%, var(--color-monster-silver));
  --color-candy-red: color-mix(in srgb, var(--color-monster-red) 40%, var(--color-monster-blond));
}
.of-explain {
  --tone: var(--sage);
}
/* Rust, as an old padlock. */
.of-lock {
  --tone: color-mix(in srgb, var(--clay) 60%, var(--slate));
}
.shackle {
  fill: none;
  stroke: color-mix(in srgb, var(--color-monster-eye) 62%, var(--color-candy-ink));
  stroke-width: 13;
}
.steel {
  fill: color-mix(in srgb, var(--color-monster-eye) 46%, var(--color-candy-ink));
}
.drum {
  fill: var(--ink);
}
.set {
  fill: var(--gold);
}
/* A receiver at night. */
.of-radio {
  --tone: color-mix(in srgb, var(--slate) 70%, var(--ink));
}
.notch {
  stroke: var(--gold);
  stroke-width: 2;
}
.needle {
  stroke: color-mix(in srgb, var(--color-monster-red) 75%, var(--color-monster-eye));
  stroke-width: 3;
  stroke-linecap: round;
}
.knob {
  fill: var(--paper);
}
.grip {
  stroke: var(--ink);
  stroke-width: 4;
  stroke-linecap: round;
}
.faint {
  opacity: 0.7;
}
.told {
  fill: color-mix(in srgb, var(--color-monster-eye) 16%, transparent);
}
.guess {
  fill: var(--paper);
}
.telling {
  fill: var(--color-monster-eye);
  font: 600 14px var(--font-display);
  dominant-baseline: central;
}
.middle {
  text-anchor: middle;
}
.guessed {
  fill: var(--color-candy-ink);
  font-weight: 700;
  font-size: 16px;
}
</style>
