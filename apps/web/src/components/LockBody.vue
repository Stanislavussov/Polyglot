<template>
  <!-- A steel padlock, the same in both themes; what it is opened with goes inside. -->
  <div :class="['lock mx-auto w-full', { open, shut }]" role="group" :aria-label="label">
    <svg class="shackle mx-auto block" viewBox="0 0 120 84" aria-hidden="true"><path d="M22 84V50a38 38 0 0 1 76 0v34" /></svg>
    <div class="body rounded-3xl"><slot /></div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ open: boolean; /** The last code was wrong. */ shut: boolean; label: string }>();
</script>

<style scoped>
.lock {
  --steel: color-mix(in srgb, var(--color-monster-eye) 26%, var(--color-candy-ink));
  --steel-light: color-mix(in srgb, var(--color-monster-eye) 40%, var(--color-candy-ink));
  color: var(--color-monster-eye);
}
.shackle {
  width: 7.5rem;
  margin-bottom: -1.25rem;
  fill: none;
  stroke: var(--steel-light);
  stroke-width: 20;
  transform: translateY(0.5rem);
  transform-origin: 82% 100%;
  transition: transform 0.45s cubic-bezier(0.3, 1.4, 0.5, 1);
}
.open .shackle {
  transform: translateY(-0.4rem) rotate(-14deg);
}
.body {
  position: relative;
  background-color: var(--steel);
  background-image: linear-gradient(160deg, var(--steel-light), var(--steel) 45%);
}
.shut .body {
  animation: shake 0.35s;
}
/* A phone on its side has no height to spare. */
@media (max-height: 480px) {
  .shackle {
    width: 5rem;
  }
}
@keyframes shake {
  20%,
  60% {
    transform: translateX(-6px);
  }
  40%,
  80% {
    transform: translateX(6px);
  }
}
</style>
