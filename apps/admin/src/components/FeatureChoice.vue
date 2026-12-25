<template>
  <fieldset>
    <legend class="block text-sm font-medium text-gray-700">What it opens</legend>
    <SegmentedControl v-model="gift" class="mt-2" label="What it opens" :options="GIFTS" />
    <p v-if="gift !== 'features'" class="mt-2 text-sm text-gray-500">
      Everything the plan has, with its limits. After the days end the person is back on Free; words and cards stay.
      Whoever already pays, or has a better plan, keeps it, and nothing is spent.
    </p>
    <div v-else class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
      <CheckboxField
        v-for="feature in grantableFeatureSchema.options"
        :key="feature"
        :label="FEATURE_LABELS[feature] ?? feature"
        :model-value="modelValue.includes(feature)"
        @update:model-value="toggle(feature, $event)"
      />
    </div>
    <FormField
      v-if="gift === 'features' && modelValue.includes(EXTENSION_FEATURE)"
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
import { EXTENSION_FEATURE, FEATURE_LABELS, GIFTS, type Gift } from "../lib/access";
import CheckboxField from "./ui/CheckboxField.vue";
import FormField from "./ui/FormField.vue";
import SegmentedControl from "./ui/SegmentedControl.vue";

const props = defineProps<{ modelValue: string[] }>();
const gift = defineModel<Gift>("gift", { required: true });
const extensionDaily = defineModel<string | number>("extensionDaily", { required: true });
const emit = defineEmits<{ "update:modelValue": [value: string[]] }>();

function toggle(feature: string, on: boolean): void {
  const rest = props.modelValue.filter((item) => item !== feature);
  emit("update:modelValue", on ? [...rest, feature] : rest);
}
</script>
