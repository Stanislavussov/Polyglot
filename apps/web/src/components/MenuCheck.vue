<template>
  <label
    :class="[
      'flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-base',
      disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer [@media(hover:hover)]:hover:bg-surface-muted',
    ]"
  >
    <input
      type="checkbox"
      class="size-5 shrink-0"
      :checked="checked"
      :indeterminate="some"
      :disabled="disabled"
      @change="emit('change', ($event.target as HTMLInputElement).checked)"
    />
    <span class="flex min-w-0 flex-1 flex-col break-words"><slot /></span>
  </label>
</template>

<script setup lang="ts">
// One tick row of a floating panel. `some`: a row that stands for the whole list, of which only a part is ticked.
defineProps<{ checked: boolean; some?: boolean; disabled?: boolean }>();
const emit = defineEmits<{ change: [checked: boolean] }>();
</script>
