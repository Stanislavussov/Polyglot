<template>
  <!-- Top of the screen: the bottom belongs to the phone's floating action button. Above an open sheet: a refused save is told there. -->
  <div class="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-[60] flex justify-center px-4" role="status" aria-live="polite">
    <Transition
      enter-from-class="-translate-y-2 opacity-0"
      leave-to-class="-translate-y-2 opacity-0"
      enter-active-class="transition duration-200"
      leave-active-class="transition duration-200"
    >
      <p v-if="toastMessage" class="flex items-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm font-medium text-surface shadow-level3">
        <component :is="toastFailed ? CircleAlert : Check" class="size-4 shrink-0" aria-hidden="true" /><span class="min-w-0 whitespace-pre-line break-words">{{ toastMessage }}</span>
      </p>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { Check, CircleAlert } from "lucide-vue-next";
import { toastFailed, toastMessage } from "../lib/toast";
</script>
