<template>
  <!-- Someone in the transcript is about to speak; the status line says who, for screen readers. -->
  <span class="inline-flex h-12 items-center gap-1.5 rounded-2xl px-4" aria-hidden="true">
    <span v-for="index in 3" :key="index" class="typing-dot size-2 rounded-full bg-current" :style="{ animationDelay: `${(index - 1) * 160}ms` }" />
  </span>
</template>

<style scoped>
.typing-dot {
  opacity: 0.35;
}

@media (prefers-reduced-motion: no-preference) {
  .typing-dot {
    animation: typing-dot 1.2s ease-in-out infinite;
  }
}

@keyframes typing-dot {
  0%,
  60%,
  100% {
    opacity: 0.35;
    transform: translateY(0);
  }
  30% {
    opacity: 1;
    transform: translateY(-3px);
  }
}
</style>
