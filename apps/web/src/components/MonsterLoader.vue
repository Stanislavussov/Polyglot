<template>
  <!-- `inline`: a small monster beside text-shaped lines, for a paragraph loading inside a card; `onMuted`: on a tonal panel, where the plain bars vanish. -->
  <div :class="inline ? 'flex items-start gap-3 py-1' : ['flex flex-col items-center gap-5', compact ? 'py-4' : 'py-10']">
    <svg
      viewBox="0 0 64 64"
      :class="['monster shrink-0 overflow-visible', !ownMonster && 'silhouette', inline ? 'size-10' : compact ? 'size-16' : 'size-24']"
      fill="currentColor"
      aria-hidden="true"
      :data-prerendered="PRERENDERED"
    >
      <MonsterBody />
    </svg>
    <div v-if="inline" class="min-w-0 flex-1 space-y-2">
      <p v-if="label" class="text-sm font-medium text-ink-muted" role="status">{{ label }}</p>
      <div class="space-y-2" aria-hidden="true">
        <div class="h-3.5 w-full rounded" :class="onMuted ? 'skeleton-on-muted' : 'skeleton'" />
        <div class="h-3.5 w-11/12 rounded" :class="onMuted ? 'skeleton-on-muted' : 'skeleton'" />
        <div class="h-3.5 w-2/3 rounded" :class="onMuted ? 'skeleton-on-muted' : 'skeleton'" />
      </div>
    </div>
    <template v-else>
      <p v-if="label" class="text-center text-sm font-medium text-ink-muted" role="status">{{ label }}</p>
      <div class="w-full max-w-md space-y-3" aria-hidden="true">
        <div class="skeleton mx-auto h-5 w-2/3 rounded" />
        <div class="skeleton h-4 w-full rounded" />
        <div class="skeleton mx-auto h-4 w-5/6 rounded" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ownMonster } from "../lib/own-monster";
import { PRERENDERED } from "../lib/prerendered";
import MonsterBody from "./MonsterBody.vue";

defineProps<{ label?: string; compact?: boolean; inline?: boolean; onMuted?: boolean }>();
</script>

<style scoped>
.skeleton {
  background: linear-gradient(
    90deg,
    var(--color-surface-muted) 0%,
    var(--color-surface-muted) 35%,
    var(--color-line) 50%,
    var(--color-surface-muted) 65%,
    var(--color-surface-muted) 100%
  );
  background-size: 300% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

/* The app's own monster waits as a quiet shape; a learner's keeps its colours. */
.silhouette {
  color: var(--color-silhouette);
  --color-monster-eye: var(--color-surface);
  --color-monster-pupil: var(--color-line);
}

.monster {
  animation: bob 1.4s ease-in-out infinite;
}

:deep(.pupils) {
  animation: blink 4.2s infinite;
  transform-box: fill-box;
  transform-origin: center;
}

@keyframes shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}

@keyframes bob {
  0%, 100% { transform: translateY(0); opacity: 0.85; }
  50% { transform: translateY(-4px); opacity: 1; }
}

@keyframes blink {
  0%, 92%, 100% { transform: scaleY(1); }
  95% { transform: scaleY(0.1); }
}
</style>
