<template>
  <!-- Days towards a reward: the words say everything, the bar only shows it. -->
  <div>
    <p class="break-words text-base font-semibold">{{ label }}</p>
    <div class="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
      <div class="h-full rounded-full bg-primary" :style="{ width: `${Math.min(100, (days / total) * 100)}%` }" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ label: string; days: number; total: number }>();
</script>
