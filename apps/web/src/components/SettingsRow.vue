<template>
  <!-- One line of the settings list: its name, what is set now, and a sheet with the setting itself. -->
  <div>
    <button
      type="button"
      class="state-layer -mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 text-left text-base font-medium"
      aria-haspopup="dialog"
      @click="press"
    >
      <component :is="icon" class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
      <span class="min-w-0 flex-1 break-words py-2">{{ title }}</span>
      <span v-if="value" class="max-w-[45%] break-words py-2 text-right text-sm font-normal text-ink-muted">{{ value }}</span>
      <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
    </button>
    <BottomSheet v-if="$slots.default" :done="done" :open="open" @close="open = false">
      <template #title>{{ title }}</template>
      <slot />
    </BottomSheet>
  </div>
</template>

<script setup lang="ts">
import { ChevronRight } from "lucide-vue-next";
import { type Component, useSlots } from "vue";
import BottomSheet from "./BottomSheet.vue";

// Without a default slot the row has no sheet of its own: it only reports the press.
defineProps<{ icon: Component; title: string; value?: string; done?: boolean }>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ press: [] }>();
const slots = useSlots();

function press(): void {
  if (slots.default) open.value = true;
  else emit("press");
}
</script>
