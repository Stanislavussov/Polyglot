<template>
  <div role="group" aria-labelledby="customs-level" class="space-y-2">
    <p id="customs-level" class="text-base">{{ t("web.customs.level") }}</p>
    <div class="flex flex-wrap gap-2">
      <ToggleChip v-for="level in CUSTOMS_LEVELS" :key="level" :pressed="modelValue === level" @click="emit('update:modelValue', level)">{{ level }}</ToggleChip>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CUSTOMS_LEVELS, type CustomsLevel } from "@polyglot/core/word-customs";
import { t } from "../lib/i18n";
import ToggleChip from "./ToggleChip.vue";

defineProps<{ modelValue: CustomsLevel | "" }>();
const emit = defineEmits<{ "update:modelValue": [level: CustomsLevel] }>();
</script>
