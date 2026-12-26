<template>
  <div role="group" :aria-labelledby="id" class="space-y-2">
    <p :id="id" class="text-base font-medium">{{ t("web.run.level") }}</p>
    <div class="flex flex-wrap gap-2">
      <ToggleChip v-for="level in levels" :key="level" :pressed="level === modelValue" @click="emit('update:modelValue', level)">{{ level }}</ToggleChip>
    </div>
    <!-- "A1" alone says nothing to someone who has only begun. -->
    <p role="status" class="text-sm text-ink-muted">{{ modelValue }} · {{ t(`web.level.${modelValue}`) }}</p>
  </div>
</template>

<script setup lang="ts" generic="T extends GoalLevel">
import { useId } from "vue";
import { t } from "../vue/i18n";
import type { GoalLevel } from "../lib/types";
import ToggleChip from "./ToggleChip.vue";

defineProps<{ levels: readonly T[]; modelValue: T }>();
const emit = defineEmits<{ "update:modelValue": [level: T] }>();
const id = useId();
</script>
