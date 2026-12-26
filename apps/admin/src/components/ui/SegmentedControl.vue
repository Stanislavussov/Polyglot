<template>
  <div role="group" :aria-label="label" class="flex w-full overflow-hidden rounded-md border border-gray-300 shadow-sm sm:inline-flex sm:w-auto">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="option.value === modelValue"
      :title="option.about"
      :disabled="disabled"
      class="flex-1 border-l border-gray-300 px-2 py-1 text-sm font-medium transition-colors sm:flex-none sm:px-3 first:border-l-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 disabled:cursor-wait disabled:opacity-60"
      :class="option.value === modelValue ? 'bg-indigo-600 text-white focus-visible:ring-white' : 'bg-white text-gray-700 hover:bg-gray-50'"
      @click="option.value !== modelValue && emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
defineProps<{
  label: string;
  modelValue: T;
  options: readonly { value: T; label: string; about?: string }[];
  disabled?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: T] }>();
</script>
