<template>
  <button type="button" :class="['flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl border px-2 py-1 text-center text-sm font-semibold leading-tight transition-colors [overflow-wrap:anywhere] motion-reduce:transition-none', chosen ? 'border-primary bg-primary-soft text-primary-soft-fg' : 'border-control-line bg-surface enabled:hover:bg-surface-muted', wrong && 'opacity-40 line-through']" :aria-pressed="chosen" :disabled="disabled || wrong" @click="emit('press')">
    <slot />
  </button>
</template>

<script setup lang="ts">
/** One thing to choose on the board of a scene. `wrong`: tried already. */
defineProps<{ chosen: boolean; wrong?: boolean; disabled?: boolean }>();
const emit = defineEmits<{ press: [] }>();
</script>
