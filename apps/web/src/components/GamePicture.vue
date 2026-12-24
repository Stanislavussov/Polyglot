<template>
  <!-- A moment of a game, made of the game's own parts, so the picture follows the game and the learner's own monster.
       Deep, rich colours and words first, no toys: the learners are grown-ups (owner, 2026-12-24).
       The words are in English for everyone: they are a drawing, and the title under it says the rest. -->
  <div :class="['picture relative aspect-video overflow-hidden', `of-${game}`]" aria-hidden="true">
    <svg v-if="game === 'snake'" class="absolute inset-0 size-full" viewBox="0 0 320 180">
      <defs>
        <linearGradient :id="paint" gradientUnits="userSpaceOnUse" x1="72" y1="72" x2="264" y2="168">
          <stop offset="0" stop-color="var(--color-kids-blue)" />
          <stop offset="1" stop-color="var(--color-kids-green)" />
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

    <img v-else src="/games/run.webp" alt="" width="880" height="495" class="absolute inset-0 size-full object-cover" />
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
<style scoped>
/* The same in both themes, like the photo of the run beside them. */
.of-snake {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--color-kids-purple) 55%, var(--color-candy-ink)),
    color-mix(in srgb, var(--color-kids-blue) 45%, var(--color-candy-ink))
  );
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
/* The app's monster takes the text blue, too dark here in the light theme. */
.of-feed,
.of-explain {
  --color-primary-text: color-mix(in srgb, var(--color-kids-blue) 60%, var(--color-monster-eye));
}
/* The game's own scene at dusk: its everyday greys keep the words readable in play, here colour comes first. */
.of-feed {
  --dusk: color-mix(in srgb, var(--color-kids-blue) 45%, var(--color-candy-ink));
  --color-scene-sky-top: color-mix(in srgb, var(--color-kids-purple) 40%, var(--color-candy-ink));
  --color-scene-sky-low: color-mix(in srgb, var(--color-candy-red) 75%, var(--color-kids-purple));
  --color-scene-star: var(--color-monster-eye);
  --color-scene-far: color-mix(in srgb, var(--color-kids-purple) 60%, var(--dusk));
  --color-scene-mid: color-mix(in srgb, var(--color-kids-purple) 28%, var(--dusk));
  --color-scene-near: color-mix(in srgb, var(--dusk) 75%, var(--color-candy-ink));
  --color-scene-tree: color-mix(in srgb, var(--dusk) 60%, var(--color-candy-ink));
}
.of-explain {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--color-kids-green) 60%, var(--color-candy-ink)),
    color-mix(in srgb, var(--color-kids-blue) 50%, var(--color-candy-ink))
  );
}
.of-lock {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--color-candy-red) 45%, var(--color-candy-ink)),
    color-mix(in srgb, var(--color-kids-purple) 45%, var(--color-candy-ink))
  );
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
  fill: var(--color-candy-ink);
}
.set {
  fill: var(--color-candy-yellow);
}
.told {
  fill: color-mix(in srgb, var(--color-monster-eye) 16%, transparent);
}
.guess {
  fill: var(--color-monster-eye);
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
