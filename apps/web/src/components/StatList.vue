<template>
  <!-- Lines on a phone: three narrow columns broke every caption into pieces. -->
  <dl class="grid gap-3 sm:grid-cols-3">
    <div v-for="stat in stats" :key="stat.label" class="flex min-w-0 items-baseline justify-between gap-4 sm:flex-col-reverse sm:justify-end sm:gap-0">
      <dt class="min-w-0 text-base text-ink-muted">{{ stat.label }}</dt>
      <dd class="shrink-0 whitespace-nowrap text-2xl font-bold">{{ stat.value }}</dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
defineProps<{ stats: { label: string; value: number }[] }>();
</script>
