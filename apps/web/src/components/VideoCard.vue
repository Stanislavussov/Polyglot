<template>
  <li class="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div class="min-w-0 space-y-1">
      <p class="text-xl font-semibold [overflow-wrap:anywhere]">{{ title }}</p>
      <p v-if="meta" class="text-sm text-ink-muted">{{ meta }}</p>
    </div>
    <!-- Right-handed thumb zone on phones: the actions sit under the title, flush right. -->
    <div class="flex shrink-0 gap-2 self-end sm:self-auto">
      <slot />
    </div>
  </li>
</template>

<script setup lang="ts">
defineProps<{ title: string; meta?: string | null }>();
</script>
