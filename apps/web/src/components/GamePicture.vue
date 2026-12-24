<template>
  <!-- A bright moment of a game, made of the game's own parts, so the picture follows the game and the learner's own monster.
       The words are in English for everyone: they are a drawing, and the title under it says the rest. -->
  <div class="picture relative aspect-video overflow-hidden" :class="game" aria-hidden="true">
    <svg v-if="game === 'snake'" class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <g transform="translate(160 90) rotate(-9) translate(-192 -120)">
        <template v-for="(row, y) in LETTERS" :key="y">
          <g v-for="(letter, x) in row" :key="x">
            <rect v-if="!onSnake(x, y)" :x="x * 48 + 3" :y="y * 48 + 3" width="42" height="42" rx="10" class="tile" />
            <text v-if="!onSnake(x, y)" :x="x * 48 + 24" :y="y * 48 + 25" class="letter">{{ letter }}</text>
          </g>
        </template>
        <polyline :points="SNAKE.map(([x, y]) => `${x * 48 + 24},${y * 48 + 24}`).join(' ')" class="snake" />
        <text v-for="[x, y] in SNAKE" :key="`${x}-${y}`" :x="x * 48 + 24" :y="y * 48 + 25" class="letter on-snake">{{ LETTERS[y]?.[x] }}</text>
        <g :transform="`translate(${HEAD[0] * 48 + 24} ${HEAD[1] * 48 + 6})`">
          <g v-for="side in [-10, 10]" :key="side">
            <circle :cx="side" r="7.5" fill="var(--color-monster-eye)" />
            <circle :cx="side + 1.5" cy="0.5" r="3.6" fill="var(--color-monster-pupil)" />
          </g>
        </g>
      </g>
    </svg>

    <template v-else-if="game === 'feed'">
      <FeedScene />
      <div class="absolute bottom-[4%] left-1/2 h-[52%] -translate-x-1/2"><FeedMonster mood="open" /></div>
      <span v-for="sweet in SWEETS" :key="sweet.word" class="sweet absolute w-max text-xl font-bold" :style="{ '--candy': `var(--color-candy-${sweet.color})`, left: sweet.left, top: sweet.top, rotate: sweet.turn }">
        <span class="pill"><span class="px-4">{{ sweet.word }}</span></span>
      </span>
    </template>

    <svg v-else-if="game === 'explain'" class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <circle cx="78" cy="196" r="118" class="glow" />
      <svg x="8" y="62" width="112" height="120" viewBox="4 -4 56 60" class="overflow-visible text-primary" fill="currentColor"><MonsterBody face="happy" /></svg>
      <path d="M134 30h152a18 18 0 0 1 18 18v14a18 18 0 0 1-18 18H134a18 18 0 0 1-18-18V48a18 18 0 0 1 18-18z" class="told" />
      <path d="M278 74h20l4 20z" class="told" />
      <text x="210" y="56" class="telling">Red, sweet, on a tree</text>
      <circle cx="218" cy="128" r="38" class="guess" />
      <circle cx="170" cy="134" r="8" class="guess" />
      <circle cx="152" cy="130" r="4.5" class="guess" />
      <image href="/kids/pictures/apple.svg" x="190" y="99" width="56" height="56" />
    </svg>

    <img v-else src="/games/run.webp" alt="" width="880" height="495" class="absolute inset-0 size-full object-cover" />
  </div>
</template>

<script setup lang="ts">
import type { GamePage } from "../lib/learn-modes";
import FeedMonster from "./FeedMonster.vue";
import FeedScene from "./FeedScene.vue";
import MonsterBody from "./MonsterBody.vue";

defineProps<{ game: GamePage }>();

// Wider and taller than the picture: the board runs off every edge of it.
const LETTERS = ["KAEWPLUD", "BMONITHG", "RCASTVEF", "OYLHERSN", "DIUGNABK"];
const SNAKE = [
  [1, 1],
  [2, 1],
  [3, 1],
  [3, 2],
  [4, 2],
  [4, 3],
  [5, 3],
] as const;
const HEAD = SNAKE[6];
const onSnake = (x: number, y: number): boolean => SNAKE.some(([a, b]) => a === x && b === y);

const SWEETS = [
  { word: "cat", color: "yellow", left: "4%", top: "12%", turn: "-9deg" },
  { word: "Katze", color: "green", left: "34%", top: "7%", turn: "4deg" },
  { word: "gato", color: "red", left: "67%", top: "20%", turn: "10deg" },
];
</script>

<style scoped src="../styles/sweet.css"></style>
<style scoped>
.picture.snake {
  background: linear-gradient(135deg, var(--color-candy-yellow), var(--color-kids-pink));
}
.tile {
  fill: var(--color-monster-eye);
}
.letter {
  fill: var(--color-candy-ink);
  font: 700 22px var(--font-display);
  text-anchor: middle;
  dominant-baseline: central;
}
polyline.snake {
  fill: none;
  stroke: var(--color-kids-blue);
  stroke-width: 40;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.on-snake {
  fill: var(--color-monster-eye);
}
/* The game's own scene at sunset: its everyday greys keep the words readable in play, here colour comes first. */
.picture.feed {
  --color-scene-sky-top: var(--color-kids-purple);
  --color-scene-sky-low: var(--color-candy-yellow);
  --color-scene-star: var(--color-monster-eye);
  --color-scene-far: color-mix(in srgb, var(--color-kids-pink) 75%, var(--color-kids-purple));
  --color-scene-mid: color-mix(in srgb, var(--color-candy-green) 80%, var(--color-kids-blue));
  --color-scene-near: var(--color-kids-green);
  --color-scene-tree: color-mix(in srgb, var(--color-kids-green) 70%, var(--color-candy-ink));
}
.picture.explain {
  background: linear-gradient(135deg, var(--color-kids-purple), var(--color-kids-pink));
}
.glow {
  fill: var(--color-candy-yellow);
}
.told {
  fill: var(--color-candy-green);
}
.telling {
  fill: var(--color-candy-ink);
  font: 700 15px var(--font-display);
  text-anchor: middle;
  dominant-baseline: central;
}
.guess {
  fill: var(--color-monster-eye);
}
</style>
