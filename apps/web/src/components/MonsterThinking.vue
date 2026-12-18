<template>
  <!-- The web's wait animation, and the bot's wait phrase (in the learner's languages) beside it. `mood` is what the
       monster does while it waits: floats and thinks in a breathing halo, runs, searches with a lens, rides a bike or
       skates. Every motion is a slow, even loop: the earlier sway, ear flaps and orbits that sped up and braked read as
       jittery. The phrase has a fixed slot and cross-fades, so a new phrase never shifts the card.
       `size="sm"`: the figure alone, 44px drawn over a 28px place (the emoji's, beside the translate card's word): any
       smaller and the skates, lens and bike read as specks; the 8px it spills on each side is the card's own gaps.
       `figure` off: the phrase alone, in the placeholder row where the translation will land. -->
  <!-- Every loop runs on the page's clock (`--since`): the card swaps its placeholder for the word mid-wait, which
       remounts the monster, and a loop starting over at that moment made it pop into another pose. -->
  <div class="clock flex items-center gap-4" :style="{ '--since': since }">
    <div
      v-if="figure"
      :class="['relative grid shrink-0 place-items-center', size === 'sm' ? '-m-2 size-11' : 'size-12', `mood-${mood}`]"
      aria-hidden="true"
    >
      <template v-if="mood === 'think'">
        <span class="halo absolute inset-0 rounded-full bg-accent" />
        <span class="orbit absolute inset-0">
          <span v-for="n in 3" :key="n" class="absolute inset-0" :style="{ transform: `rotate(${-n * 22}deg)`, opacity: 1 - (n - 1) * 0.3 }">
            <span class="absolute left-1/2 top-0 -translate-x-1/2 rounded-full bg-primary" :class="n === 1 ? 'size-1.5' : 'size-1'" />
          </span>
        </span>
        <svg viewBox="0 0 64 64" class="float relative size-8 text-primary" fill="currentColor"><MonsterBody /></svg>
      </template>

      <svg v-else viewBox="0 0 64 64" class="size-full overflow-visible text-primary" fill="currentColor">
        <!-- Runs to the right in a real gait: thigh and shin per leg, half a stride apart; the body sinks as a foot takes
             the weight and lifts in the flight between steps, leaning into the run; its shadow shrinks as it lifts. -->
        <template v-if="mood === 'run'">
          <ellipse class="run-shadow" cx="32" cy="57" rx="10" ry="1.6" fill="var(--color-monster-shadow)" />
          <g class="streaks" stroke="var(--color-ink-muted)" stroke-width="2.5" stroke-linecap="round" fill="none">
            <path d="M1 24h8" /><path d="M4 32h7" /><path d="M1 40h6" />
          </g>
          <g class="run-body">
            <g v-for="leg in ['far', 'near']" :key="leg" :class="['run-thigh', `run-${leg}`]" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none" :opacity="leg === 'far' ? 0.6 : 1">
              <path d="M31 37v8" />
              <g class="run-shin"><path d="M31 45v8h3" stroke-linejoin="round" /></g>
            </g>
            <g transform="translate(9 2) scale(0.72) rotate(8 32 40)"><MonsterBody class="look-ahead" /></g>
          </g>
        </template>

        <!-- Searches like a detective: the lens held up to one eye, which looks huge through it; the head turns from side to
             side with the lens, stops to look closer, and both eyes keep to where it looks. -->
        <template v-else-if="mood === 'search'">
          <ellipse cx="31" cy="57" rx="9" ry="1.5" fill="var(--color-monster-shadow)" opacity="0.3" />
          <g stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none">
            <path d="M27 38l-1 16h-3" /><path d="M35 38l1 16h3" />
          </g>
          <g class="search-body">
            <g transform="translate(7 3) scale(0.74)"><MonsterBody class="follow" /></g>
            <g class="lens">
              <path d="M42.5 33.5l7 7" stroke="var(--color-ink-muted)" stroke-width="3.5" stroke-linecap="round" />
              <circle cx="37" cy="28" r="7.5" fill="var(--color-monster-eye)" />
              <circle class="lens-pupil" cx="37" cy="28.6" r="3.6" fill="var(--color-monster-pupil)" />
              <path d="M32.5 25a5.5 5.5 0 0 1 3.5 -3" stroke="var(--color-accent)" stroke-width="1.5" stroke-linecap="round" fill="none" />
              <circle cx="37" cy="28" r="7.5" fill="none" stroke="var(--color-ink-muted)" stroke-width="2.5" />
            </g>
          </g>
        </template>

        <!-- Rides a bike: the feet stay on the pedals all the way round (the joint angles are worked out for each turn of
             the crank), the wheels turn at the same steady speed, the road runs past. -->
        <template v-else-if="mood === 'bike'">
          <g class="road" stroke="var(--color-ink-muted)" stroke-width="2" stroke-linecap="round" stroke-dasharray="6 8"><path d="M2 63h60" /></g>
          <g class="bike-thigh bike-far" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" fill="none" opacity="0.55">
            <path d="M29 37v10" /><g class="bike-shin bike-far-shin"><path d="M29 47v10h2.5" stroke-linejoin="round" /></g>
          </g>
          <g stroke="var(--color-ink-muted)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
            <path d="M14 52h17l14-14M14 52l14-13h17M31 52l-3-13M45 36l5 16M45 36l-1-5M41.5 31h5M25 38.5h6" />
            <g class="wheel"><circle cx="14" cy="52" r="9" /><path d="M14 43v18M5 52h18" stroke-width="1.6" /></g>
            <g class="wheel"><circle cx="50" cy="52" r="9" /><path d="M50 43v18M41 52h18" stroke-width="1.6" /></g>
            <g class="crank"><path d="M26 52h10" stroke-width="2" /></g>
          </g>
          <g class="bike-rock"><g transform="translate(10 6) scale(0.62) rotate(6 32 40)"><MonsterBody class="look-ahead" /></g></g>
          <g class="bike-thigh bike-near" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" fill="none">
            <path d="M29 37v10" /><g class="bike-shin bike-near-shin"><path d="M29 47v10h2.5" stroke-linejoin="round" /></g>
          </g>
        </template>

        <!-- Skates, seen from the side, the way skaters move: low on a deeply bent leg, gliding on it while the other leg
             pushes back and out with its blade flat on the ice, then lifts and swings in under the body for the next
             stroke. The ice runs past at an even speed — the glide is what sells it. Each boot turns at the ankle
             against the leg, so its blade stays level with the ice through the whole stroke. -->
        <template v-else>
          <ellipse cx="32" cy="58" rx="12" ry="1.5" fill="var(--color-monster-shadow)" opacity="0.3" />
          <g class="ice" stroke="var(--color-ink-muted)" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="12 9" opacity="0.6">
            <path d="M4 59.5h56" />
          </g>
          <g class="skate-body">
            <path class="skate-arm skate-far" d="M31 24v9" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" opacity="0.55" />
            <g v-for="leg in ['far', 'near']" :key="leg" :class="['skate-thigh', `skate-${leg}`]" stroke-linecap="round" stroke-linejoin="round" fill="none" :opacity="leg === 'far' ? 0.55 : 1">
              <path d="M31 31v11" stroke="currentColor" stroke-width="4" />
              <g class="skate-shin">
                <path d="M31 42v10" stroke="currentColor" stroke-width="4" />
                <g class="skate-boot">
                  <path d="M31 50v4h4.5" stroke="var(--color-ink)" stroke-width="4.5" />
                  <path d="M29.5 57h8.5q2 0 2.2-2" stroke="var(--color-ink-muted)" stroke-width="2.2" />
                  <path d="M30.5 55v2M35 55v2" stroke="var(--color-ink-muted)" stroke-width="1.8" />
                </g>
              </g>
            </g>
            <g transform="translate(11 0) scale(0.6) rotate(14 32 40)"><MonsterBody class="look-ahead" /></g>
            <path class="skate-arm skate-near" d="M31 24v9" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" />
          </g>
        </template>
      </svg>
    </div>

    <!-- With content (the translate card's placeholder row), the phrase takes one line under it instead of two. -->
    <div v-if="label !== undefined && $slots.default" class="min-w-0 flex-1">
      <slot />
      <div class="relative mt-1 h-7" role="status">
        <Transition name="phrase">
          <p :key="label" class="absolute inset-x-0 top-1/2 line-clamp-1 -translate-y-1/2 text-sm text-ink-muted">{{ label }}</p>
        </Transition>
      </div>
    </div>
    <div v-else-if="label !== undefined" class="relative min-h-[2.75rem] min-w-0 flex-1" role="status">
      <Transition name="phrase">
        <p :key="label" class="absolute inset-x-0 top-1/2 line-clamp-2 -translate-y-1/2 text-sm text-ink-muted">{{ label }}</p>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MonsterMood } from "../lib/monster-moods";
import MonsterBody from "./MonsterBody.vue";

const since = `${-Math.round(performance.now())}ms`;

withDefaults(defineProps<{ label?: string; size?: "sm" | "md"; figure?: boolean; mood?: MonsterMood }>(), {
  label: undefined,
  size: "md",
  figure: true,
  mood: "think",
});
</script>

<style scoped>
/* Sine-like easing on every loop that turns back; constant speed (linear) on every loop that goes round. */
svg :deep(.ear) {
  transform-box: fill-box;
  animation: ear 3.2s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}
svg :deep(.ear-left) {
  transform-origin: 100% 100%;
}
svg :deep(.ear-right) {
  transform-origin: 0% 100%;
}
svg :deep(.eyes) {
  transform-box: fill-box;
  transform-origin: center;
  animation: blink 4.8s ease-in-out infinite;
}
svg :deep(.pupils) {
  animation: look 6.4s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
svg :deep(.look-ahead .pupils) {
  animation: none;
  transform: translate(2px, 0);
}

.float {
  transform-origin: 50% 90%;
  animation: float 3.2s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}
.halo {
  animation: breathe 3.2s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}
.orbit {
  animation: orbit 2.8s linear infinite;
}

/* Run: one stride is 0.6s, so a step every 0.3s; every joint turns around its own point in the drawing. */
.run-thigh,
.run-shin,
.bike-thigh,
.bike-shin,
.run-body,
.search-body,
.skate-body,
.lens,
.run-shadow,
.bike-rock {
  transform-box: view-box;
}
.run-thigh {
  transform-origin: 31px 37px;
  animation: run-thigh 0.6s linear infinite;
}
.run-shin {
  transform-origin: 31px 45px;
  animation: run-shin 0.6s linear infinite;
}
.run-body {
  transform-origin: 32px 56px;
  animation: run-bounce 0.3s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}
.run-shadow {
  transform-origin: 32px 57px;
  animation: run-shadow 0.3s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}
.streaks path {
  animation: streak 0.6s linear infinite;
}

/* Search: one 4s look — turn one way, stop and look closer, turn the other way, stop again, come back. */
.lens {
  transform-box: view-box;
  transform-origin: 37px 28px;
  animation: lens 4s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
.lens-pupil {
  animation: follow 4s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
.search-body {
  transform-origin: 31px 56px;
  animation: search-lean 4s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
svg :deep(.follow .pupils) {
  animation: follow 4s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}

/* Bike: one turn of the crank a second; the leg keyframes are the joint angles that keep each foot on its pedal. */
.wheel {
  transform-box: fill-box;
  transform-origin: center;
  animation: orbit 1s linear infinite;
}
.crank {
  transform-box: view-box;
  transform-origin: 31px 52px;
  animation: orbit 1s linear infinite;
}
.bike-thigh {
  transform-origin: 29px 37px;
}
.bike-shin {
  transform-origin: 29px 47px;
}
.bike-near {
  animation: bike-near-thigh 1s linear infinite;
}
.bike-near-shin {
  animation: bike-near-shin 1s linear infinite;
}
.bike-far {
  animation: bike-near-thigh 1s linear infinite;
}
.bike-far-shin {
  animation: bike-near-shin 1s linear infinite;
}
.bike-rock {
  transform-origin: 30px 38px;
  animation: bike-rock 0.5s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
}
.road {
  animation: road 0.5s linear infinite;
}

/* Skate: one stroke with each leg in 2.4s — a long glide, then the push; the far leg half a cycle behind. */
.skate-thigh,
.skate-shin,
.skate-boot,
.skate-arm {
  transform-box: view-box;
  animation-duration: 2.4s;
  animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1);
  animation-iteration-count: infinite;
}
.skate-thigh {
  transform-origin: 31px 31px;
  animation-name: skate-thigh;
}
.skate-shin {
  transform-origin: 31px 42px;
  animation-name: skate-shin;
}
.skate-boot {
  transform-origin: 31px 52px;
  animation-name: skate-boot;
}
/* The arm swings against the leg on its side, as a skater's does: forward while that leg pushes back. */
.skate-arm {
  transform-origin: 31px 24px;
  animation-name: skate-arm;
}
.skate-body {
  transform-origin: 32px 56px;
  animation: skate-surge 1.2s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
.ice {
  animation: ice 0.7s linear infinite;
}

/* The page's clock for every loop, then each part's own offset within its loop; last, so they win over the shorthands. */
.clock :deep(*) {
  animation-delay: var(--since);
}
.clock :deep(.ear-right) {
  animation-delay: calc(var(--since) - 1.6s);
}
.clock .run-far,
.clock .run-far .run-shin,
.clock .streaks path:nth-child(3) {
  animation-delay: calc(var(--since) - 0.3s);
}
.clock .streaks path:nth-child(2) {
  animation-delay: calc(var(--since) - 0.15s);
}
.clock .bike-far,
.clock .bike-far-shin {
  animation-delay: calc(var(--since) - 0.5s);
}
.clock .skate-far,
.clock .skate-far .skate-shin,
.clock .skate-far .skate-boot {
  animation-delay: calc(var(--since) - 1.2s);
}

@keyframes float {
  0%, 100% { transform: translateY(0) rotate(-3deg) scale(1.03, 0.97); }
  50% { transform: translateY(-3px) rotate(3deg) scale(0.98, 1.02); }
}
@keyframes ear {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(-7deg); }
}
@keyframes look {
  0%, 18%, 100% { transform: translate(0, 0); }
  28%, 46% { transform: translate(-2px, -0.5px); }
  58%, 76% { transform: translate(2px, -0.5px); }
  86% { transform: translate(0, 0.5px); }
}
@keyframes blink {
  0%, 44%, 50%, 100% { transform: scaleY(1); }
  47% { transform: scaleY(0.1); }
}
@keyframes breathe {
  0%, 100% { transform: scale(0.8); opacity: 0.14; }
  50% { transform: scale(1); opacity: 0.3; }
}
@keyframes orbit {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@keyframes run-thigh {
  0% { transform: rotate(-30deg); }
  25% { transform: rotate(5deg); }
  50% { transform: rotate(35deg); }
  70% { transform: rotate(0deg); }
  85% { transform: rotate(-40deg); }
  100% { transform: rotate(-30deg); }
}
@keyframes run-shin {
  0% { transform: rotate(5deg); }
  25% { transform: rotate(20deg); }
  50% { transform: rotate(15deg); }
  70% { transform: rotate(95deg); }
  85% { transform: rotate(40deg); }
  100% { transform: rotate(5deg); }
}
@keyframes run-bounce {
  0%, 100% { transform: translateY(0) rotate(0deg) scale(1, 1); }
  30% { transform: translateY(1.2px) scale(1.03, 0.97); }
  75% { transform: translateY(-2.2px) scale(0.98, 1.02); }
}
@keyframes run-shadow {
  0%, 100% { transform: scaleX(1); opacity: 0.18; }
  30% { transform: scaleX(1.1); opacity: 0.22; }
  75% { transform: scaleX(0.8); opacity: 0.1; }
}
@keyframes streak {
  from { transform: translateX(6px); opacity: 0; }
  30% { opacity: 1; }
  to { transform: translateX(-6px); opacity: 0; }
}
@keyframes lens {
  0%, 100% { transform: translate(-1px, 0) rotate(-8deg) scale(1); }
  28% { transform: translate(1px, 1px) rotate(0deg) scale(1); }
  33%, 42% { transform: translate(1px, 1px) rotate(0deg) scale(1.15); }
  70% { transform: translate(2px, -1px) rotate(8deg) scale(1); }
  75%, 84% { transform: translate(2px, -1px) rotate(8deg) scale(1.15); }
}
@keyframes search-lean {
  0%, 100% { transform: rotate(-6deg); }
  28%, 42% { transform: rotate(-1deg) translateY(1px); }
  70%, 84% { transform: rotate(5deg); }
}
@keyframes follow {
  0%, 100% { transform: translate(-1.5px, 0.5px); }
  28%, 42% { transform: translate(0.5px, 1.2px); }
  70%, 84% { transform: translate(2px, -0.5px); }
}
@keyframes bike-near-thigh {
  0%, 100% { transform: rotate(-59.2deg); }
  8.33% { transform: rotate(-41.4deg); }
  16.67% { transform: rotate(-20.2deg); }
  25% { transform: rotate(-5.7deg); }
  33.33% { transform: rotate(-13.3deg); }
  41.67% { transform: rotate(-20.4deg); }
  50% { transform: rotate(-28.8deg); }
  58.33% { transform: rotate(-40deg); }
  66.67% { transform: rotate(-55deg); }
  75% { transform: rotate(-70.7deg); }
  83.33% { transform: rotate(-77.5deg); }
  91.67% { transform: rotate(-72.4deg); }
}
@keyframes bike-near-shin {
  0%, 100% { transform: rotate(68.3deg); }
  8.33% { transform: rotate(43deg); }
  16.67% { transform: rotate(14.2deg); }
  25% { transform: rotate(0deg); }
  33.33% { transform: rotate(29.6deg); }
  41.67% { transform: rotate(56.1deg); }
  50% { transform: rotate(80.2deg); }
  58.33% { transform: rotate(101deg); }
  66.67% { transform: rotate(115.4deg); }
  75% { transform: rotate(118.7deg); }
  83.33% { transform: rotate(109.2deg); }
  91.67% { transform: rotate(91.1deg); }
}
@keyframes bike-rock {
  from { transform: translateY(0) rotate(-1deg); }
  to { transform: translateY(0.8px) rotate(1deg); }
}
@keyframes road {
  from { stroke-dashoffset: 0; }
  to { stroke-dashoffset: 14; }
}
@keyframes skate-thigh {
  0%, 100% { transform: rotate(-20deg); }
  35% { transform: rotate(-15deg); }
  50% { transform: rotate(10deg); }
  65% { transform: rotate(35deg); }
  72% { transform: rotate(33deg); }
  88% { transform: rotate(0deg); }
}
@keyframes skate-shin {
  0%, 100% { transform: rotate(45deg); }
  35% { transform: rotate(42deg); }
  50% { transform: rotate(25deg); }
  65% { transform: rotate(10deg); }
  72% { transform: rotate(25deg); }
  88% { transform: rotate(70deg); }
}
@keyframes skate-boot {
  0%, 100% { transform: rotate(-25deg); }
  35% { transform: rotate(-27deg); }
  50% { transform: rotate(-35deg); }
  65% { transform: rotate(-45deg); }
  72% { transform: rotate(-48deg); }
  88% { transform: rotate(-70deg); }
}
@keyframes skate-arm {
  0%, 100% { transform: rotate(35deg); }
  35% { transform: rotate(30deg); }
  50% { transform: rotate(0deg); }
  65% { transform: rotate(-45deg); }
  72% { transform: rotate(-40deg); }
  88% { transform: rotate(10deg); }
}
@keyframes skate-surge {
  0%, 100% { transform: translate(0, 0); }
  60% { transform: translate(1.5px, 1.2px); }
}
@keyframes ice {
  from { stroke-dashoffset: 0; }
  to { stroke-dashoffset: 21; }
}

.phrase-enter-active,
.phrase-leave-active {
  transition: opacity 400ms ease;
}
.phrase-enter-from,
.phrase-leave-to {
  opacity: 0;
}
</style>
