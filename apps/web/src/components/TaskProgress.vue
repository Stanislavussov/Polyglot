<template>
  <!-- Above one task at a time (the level test, a lesson): how far along it is, and the way out. -->
  <div class="flex items-center gap-3">
    <slot />
    <div
      class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-line"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(value * 100)"
      :aria-label="label"
    >
      <div class="h-full rounded-full bg-primary transition-[width]" :style="{ width: `${value * 100}%` }" />
    </div>
    <button type="button" class="btn-icon" :title="t('web.push.noticeClose')" :aria-label="t('web.push.noticeClose')" @click="emit('close')">
      <X class="size-4" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { t } from "../lib/i18n";

/** `value`: from 0 to 1. */
defineProps<{ value: number; label: string }>();
const emit = defineEmits<{ close: [] }>();
</script>
