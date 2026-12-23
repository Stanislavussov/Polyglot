<template>
  <!-- The parts a card can show, as tick tiles: Settings and the card's own sheet offer the same list. -->
  <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
    <label v-for="key in TEMPLATE_FIELD_KEYS" :key="key" class="choice">
      <input
        type="checkbox"
        class="size-5 shrink-0"
        :checked="fields[key]"
        :disabled="disabled"
        @change="emit('change', { ...fields, [key]: !fields[key] })"
      />
      {{ t(`web.template.field.${key}`) }}
    </label>
  </div>
</template>

<script setup lang="ts">
import { TEMPLATE_FIELD_KEYS } from "../lib/card-template";
import { t } from "../lib/i18n";
import type { TemplateFields } from "../lib/types";

defineProps<{ fields: TemplateFields; disabled?: boolean }>();
const emit = defineEmits<{ change: [fields: TemplateFields] }>();
</script>
