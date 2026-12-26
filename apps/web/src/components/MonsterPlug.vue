<template>
  <!-- The monster plugs itself into a browser window: waits with the plug in hand, then it is in and the monster is glad.
       The same drawing, standing still, is apps/extension/static/monster.svg. -->
  <svg viewBox="0 0 200 96" class="h-auto w-full max-w-xs overflow-visible text-primary" :class="{ connected }" :style="{ color: ownColor }" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <ellipse cx="42" cy="91" rx="24" ry="2.5" fill="var(--color-monster-shadow)" opacity="0.18" />
    <g stroke="var(--color-control-line)" stroke-width="3">
      <rect x="128" y="14" width="68" height="62" rx="9" fill="var(--color-surface)" />
      <path d="M128 29h68" />
      <rect x="121" y="43" width="7" height="18" rx="2" fill="var(--color-control-line)" />
    </g>
    <g fill="var(--color-control-line)"><circle cx="137" cy="21.5" r="2" /><circle cx="144" cy="21.5" r="2" /><circle cx="151" cy="21.5" r="2" /></g>
    <g class="page" stroke="var(--color-line)" stroke-width="4"><path d="M142 42h40" /><path d="M142 52h28" /><path d="M142 62h34" /></g>
    <path class="tick" d="M150 53l8 8 16-18" stroke="currentColor" stroke-width="6" />

    <g stroke="currentColor" stroke-width="6"><path d="M34 60v28h-5" /><path d="M50 60v28h5" /></g>
    <g class="plug">
      <path d="M32 52h56" stroke="currentColor" stroke-width="6" />
      <path d="M101 48h9M101 56h9" stroke="var(--color-ink-muted)" stroke-width="3" />
      <rect x="86" y="43" width="16" height="18" rx="5" fill="var(--color-ink-muted)" />
    </g>
    <g transform="translate(3.6 1) scale(1.2)" fill="currentColor">
      <MonsterBody class="figure" :face="connected ? 'happy' : 'calm'" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { monsterColor } from "../lib/monster-art";
import { ownMonster } from "../vue/own-monster";
import MonsterBody from "./MonsterBody.vue";

const ownColor = computed(() => (ownMonster.value ? monsterColor(ownMonster.value) : undefined));

defineProps<{ connected: boolean }>();
</script>

<style scoped>
.figure :deep(.pupils) {
  transform: translate(2.2px, 0.4px);
}
.plug {
  transition: transform 350ms ease-in;
}
.tick,
.page {
  transition: opacity 250ms ease 300ms;
}
.tick,
.connected .page {
  opacity: 0;
}
.connected .tick {
  opacity: 1;
}
.connected .plug {
  transform: translateX(19px);
}
@media (prefers-reduced-motion: reduce) {
  svg * {
    transition: none !important;
  }
}
</style>
