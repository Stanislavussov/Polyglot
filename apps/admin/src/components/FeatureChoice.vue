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
    <FormField
      v-if="modelValue.includes(EXTENSION_FEATURE)"
      id="extension-daily"
      v-model="extensionDaily"
      class="mt-3"
      label="Extension: words a day"
      required
      hint="Free up to this number. If their plan gives more, the plan's number counts."
    />
  </fieldset>
</template>

<script setup lang="ts">
import { grantableFeatureSchema } from "@polyglot/admin-contracts";
import { EXTENSION_FEATURE, FEATURE_LABELS } from "../lib/access";
import CheckboxField from "./ui/CheckboxField.vue";
import FormField from "./ui/FormField.vue";

const props = defineProps<{ modelValue: string[] }>();
const extensionDaily = defineModel<string | number>("extensionDaily", { required: true });
const emit = defineEmits<{ "update:modelValue": [value: string[]] }>();

function toggle(feature: string, on: boolean): void {
  const rest = props.modelValue.filter((item) => item !== feature);
  emit("update:modelValue", on ? [...rest, feature] : rest);
}
</script>
