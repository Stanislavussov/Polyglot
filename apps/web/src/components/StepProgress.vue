<template>
  <div class="flex items-center gap-3">
    <div class="flex w-32 shrink-0 gap-1.5" aria-hidden="true">
      <span v-for="n in total" :key="n" :class="['h-1.5 flex-1 rounded-full transition-colors', n <= current ? 'bg-primary' : 'bg-line']" />
    </div>
    <p class="min-w-0 text-sm text-ink-muted">{{ t("web.welcome.step", { current, total }) }}</p>
  </div>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";

defineProps<{ current: number; total: number }>();
</script>
