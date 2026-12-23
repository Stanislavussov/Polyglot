<template>
  <!-- An answer is on its way: two soft shapes drifting through each other. It fades in, so a wait too short
       to notice shows nothing. With reduced motion a still shape says nothing, so the words are shown instead. -->
  <span class="pulse flex h-10 items-center gap-3 text-primary">
    <span class="relative block h-5 w-12 shrink-0" aria-hidden="true">
      <span class="drift absolute left-0 top-0 size-5 rounded-full bg-current" />
      <span class="drift drift-back absolute right-0 top-0 size-5 rounded-full bg-current" />
    </span>
    <span v-if="label" class="sr-only text-sm text-ink-muted motion-reduce:not-sr-only">{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
/** Without a label it is decoration: the words must then be said somewhere else on the screen. */
defineProps<{ label?: string }>();
</script>

<style scoped>
.pulse {
  animation: pulse-in 0.5s ease-out 0.25s backwards;
}
.drift {
  opacity: 0.45;
  animation: drift 2.4s ease-in-out infinite alternate;
}
.drift-back {
  animation-name: drift-back;
}

@keyframes pulse-in {
  from {
    opacity: 0;
  }
}
@keyframes drift {
  from {
    transform: translateX(0) scale(0.7);
  }
  to {
    transform: translateX(1.75rem) scale(1);
  }
}
@keyframes drift-back {
  from {
    transform: translateX(0) scale(1);
  }
  to {
    transform: translateX(-1.75rem) scale(0.7);
  }
}
</style>
