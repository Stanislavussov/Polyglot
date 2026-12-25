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
    <button v-if="!inSheet" type="button" class="btn-icon" :title="t('web.push.noticeClose')" :aria-label="t('web.push.noticeClose')" @click="emit('close')">
      <X class="size-4" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { t } from "../lib/i18n";

/** `value`: from 0 to 1. `inSheet`: the sheet has the way out, and a second cross beside its own would read as the same. */
defineProps<{ value: number; label: string; inSheet?: boolean }>();
const emit = defineEmits<{ close: [] }>();
</script>
