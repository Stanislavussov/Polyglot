<template>
  <fieldset>
    <legend class="block text-sm font-medium text-gray-700">Features</legend>
    <div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
      <CheckboxField
        v-for="feature in grantableFeatureSchema.options"
        :key="feature"
        :label="FEATURE_LABELS[feature] ?? feature"
        :model-value="modelValue.includes(feature)"
        @update:model-value="toggle(feature, $event)"
      />
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import { grantableFeatureSchema } from "@polyglot/admin-contracts";
import { FEATURE_LABELS } from "../lib/access";
import CheckboxField from "./ui/CheckboxField.vue";

const props = defineProps<{ modelValue: string[] }>();
const emit = defineEmits<{ "update:modelValue": [value: string[]] }>();

function toggle(feature: string, on: boolean): void {
  const rest = props.modelValue.filter((item) => item !== feature);
  emit("update:modelValue", on ? [...rest, feature] : rest);
}
</script>
