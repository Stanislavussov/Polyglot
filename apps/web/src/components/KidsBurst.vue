<template>
  <!-- Joy for a right answer: it says nothing the voice does not, and never stands in the way of a finger. -->
  <div class="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
    <span v-for="(bit, i) in bits" :key="i" class="bit" :style="bit.style">
      <component :is="ICONS[bit.shape]" v-if="bit.shape === 'heart' || bit.shape === 'star'" class="size-full fill-current" />
      <img v-else :src="`/kids/pictures/${bit.shape}.svg`" alt="" class="size-full" />
    </span>
  </div>
</template>

<script setup lang="ts">
import { Heart, Star } from "lucide-vue-next";
import { KIDS_TREATS } from "../lib/kids-content";

type Shape = "heart" | "star" | (typeof KIDS_TREATS)[number];

const props = defineProps<{
  /** Where it flies from, in pixels of the screen. */
  from: { x: number; y: number };
  /** Another answer, another surprise. */
  turn: number;
  /** The end of a lesson: fireworks all over the screen instead of one burst. */
  big?: boolean;
}>();

const ICONS = { heart: Heart, star: Star };
const SHAPES: readonly (readonly Shape[])[] = [KIDS_TREATS, ["heart"], ["candy"], ["star"], ["balloon"], ["heart", "star", ...KIDS_TREATS]];
const COLORS = ["red", "yellow", "violet", "green"];
const BITS = 14;
/** Fireworks: shares of the screen, one after another. */
const SALVOS = [
  [0.5, 0.35],
  [0.2, 0.25],
  [0.8, 0.3],
  [0.3, 0.6],
  [0.7, 0.65],
] as const;
const SALVO_MS = 450;

const shapes = SHAPES[props.big ? SHAPES.length - 1 : props.turn % SHAPES.length] as readonly Shape[];
const reach = Math.min(window.innerWidth, window.innerHeight) * 0.42;

function burst(x: number, y: number, delay: number) {
  return Array.from({ length: BITS }, (_, i) => {
    const angle = (i / BITS) * Math.PI * 2 + Math.random() * 0.4;
    const far = reach * (0.55 + Math.random() * 0.45);
    return {
      shape: shapes[i % shapes.length] as Shape,
      style: {
        left: `${x}px`,
        top: `${y}px`,
        color: `var(--color-candy-${COLORS[i % COLORS.length]})`,
        "--dx": `${Math.cos(angle) * far}px`,
        "--dy": `${Math.sin(angle) * far}px`,
        "--turn": `${Math.random() * 240 - 120}deg`,
        "--size": `${0.7 + Math.random() * 0.6}`,
        animationDelay: `${delay}ms`,
      },
    };
  });
}

const bits = props.big
  ? SALVOS.flatMap(([x, y], i) => burst(x * window.innerWidth, y * window.innerHeight, i * SALVO_MS))
  : burst(props.from.x, props.from.y, 0);
</script>

<style scoped>
.bit {
  position: absolute;
  width: clamp(2rem, 7vmin, 4rem);
  aspect-ratio: 1;
  opacity: 0;
  /* As in KidsStage: without a layer of its own a flying thing leaves its edges behind in Safari. */
  will-change: transform, opacity;
  animation: fly 1.2s cubic-bezier(0.15, 0.7, 0.4, 1) both;
}
@keyframes fly {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.2);
  }
  15% {
    opacity: 1;
  }
  65% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) rotate(var(--turn)) scale(var(--size));
  }
}
/* The same joy standing still: the shapes light up around the answer and fade. */
@media (prefers-reduced-motion: reduce) {
  .bit {
    transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy)));
    animation-name: glow;
  }
}
@keyframes glow {
  50% {
    opacity: 1;
  }
}
</style>
