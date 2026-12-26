<template>
  <DialogRoot :open="open" @update:open="handleOpenChange">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
      <DialogContent
        :class="
          cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl focus:outline-none sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:pb-0',
            widthClass,
          )
        "
        :aria-describedby="undefined"
      >
        <div class="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <DialogTitle v-if="title" class="mb-4 pr-10 text-lg font-semibold text-gray-900 [overflow-wrap:anywhere]">{{ title }}</DialogTitle>
          <slot />
        </div>
        <!-- Last in the order, so that a window with a form still opens with its first field in focus. -->
        <DialogClose
          class="absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-md bg-white text-gray-600 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:right-3 sm:top-3"
          aria-label="Close"
        >
          <X class="size-5" aria-hidden="true" />
        </DialogClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { computed } from "vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    size?: "sm" | "md" | "lg";
    open?: boolean;
    title?: string;
  }>(),
  {
    size: "md",
    open: true,
    title: undefined,
  },
);

const emit = defineEmits<{
  close: [];
}>();

const widthClass = computed(() => {
  if (props.size === "sm") return "sm:max-w-sm";
  if (props.size === "lg") return "sm:max-w-lg";
  return "sm:max-w-md";
});

function handleOpenChange(value: boolean): void {
  if (!value) {
    emit("close");
  }
}
</script>
