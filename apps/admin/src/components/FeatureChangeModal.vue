<template>
  <AppModal :title="item.name" @close="emit('close')">
    <form class="space-y-4" novalidate @submit.prevent="save">
      <AlertMessage v-if="error" role="alert">{{ error }}</AlertMessage>

      <div v-if="item.movable">
        <label for="starts-with" class="mb-1 block text-sm font-medium text-gray-700">Starts with</label>
        <select
          id="starts-with"
          v-model="group"
          class="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
        >
          <option v-for="(plan, index) in list.plans" :key="plan.name" :value="plan.name">
            {{ plan.label }}{{ index === 0 ? " (everybody)" : index < list.plans.length - 1 ? " and up" : "" }}
          </option>
          <option v-for="role in list.roles" :key="role.id" :value="role.id">{{ role.label }}</option>
        </select>
      </div>

      <fieldset v-if="item.limits">
        <legend class="text-sm font-medium text-gray-700">{{ numbersTitle }}</legend>
        <p class="mt-1 text-xs text-gray-600">Empty means no limit, 0 means not in the plan.</p>
        <div class="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField
            v-for="plan in list.plans"
            :id="`limit-${plan.name}`"
            :key="plan.name"
            v-model="numbers[plan.name]!"
            :label="plan.label"
            placeholder="No limit"
          />
        </div>
      </fieldset>

      <p class="text-sm text-gray-700" aria-live="polite">
        <template v-if="losing.length">{{ losing.join(" and ") }} will lose it. </template>The website and the bot follow
        within a minute.
      </p>
      <div class="flex justify-end gap-3">
        <AppButton type="button" variant="secondary" @click="emit('close')">Cancel</AppButton>
        <AppButton type="submit" :disabled="saving">Save</AppButton>
      </div>
    </form>
  </AppModal>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { type FeatureListItem, type FeatureListResponse, featureList } from "../lib/api";
import { changeOf, losers } from "../lib/feature-list";
import AlertMessage from "./ui/AlertMessage.vue";
import AppButton from "./ui/AppButton.vue";
import AppModal from "./ui/AppModal.vue";
import FormField from "./ui/FormField.vue";

const props = defineProps<{ item: FeatureListItem; list: FeatureListResponse }>();
const emit = defineEmits<{ close: []; saved: [list: FeatureListResponse] }>();

const group = ref(props.item.group.id);
const numbers = ref<Record<string, string>>(
  Object.fromEntries(props.list.plans.map(({ name }) => [name, String(props.item.limits?.[name] ?? "")])),
);
const error = ref("");
const saving = ref(false);

const losing = computed(() => (props.item.movable ? losers(props.item, group.value, props.list) : []));
const per = Object.values(props.item.plans).find((answer) => answer?.per)?.per;
const numbersTitle = per === "day" ? "How many a day" : per === "month" ? "How many a month" : "How many";

async function save(): Promise<void> {
  const change = changeOf(props.item, group.value, numbers.value);
  if (typeof change === "string" || !props.item.id) {
    error.value = typeof change === "string" ? change : "";
    return;
  }
  saving.value = true;
  error.value = "";
  try {
    emit("saved", await featureList.change(props.item.id, change));
  } catch (err) {
    error.value = err instanceof Error ? err.message : "It was not saved";
  } finally {
    saving.value = false;
  }
}
</script>
