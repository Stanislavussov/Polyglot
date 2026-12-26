<template>
  <label class="flex min-h-11 items-center gap-3 lg:min-h-0 lg:gap-2 text-sm text-gray-700">
    <input
      :checked="modelValue"
      type="checkbox"
      class="size-5 shrink-0 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 lg:size-4"
      @change="emitValue"
    />
    {{ label }}
  </label>
</template>

<script setup lang="ts">
defineProps<{
  label: string;
  modelValue: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();

function emitValue(event: Event): void {
  emit("update:modelValue", (event.target as HTMLInputElement).checked);
}
</script>
