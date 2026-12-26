<template>
  <!-- One line in the place of the beta line and of its size, so the page stays where it is when they change places. -->
  <div class="flex min-h-11 w-full items-center gap-2 bg-primary-soft pl-4 text-sm text-primary-soft-fg sm:justify-center" :class="hideLabel ? 'pr-1' : 'pr-4'">
    <component :is="icon" v-if="icon" class="size-5 shrink-0" aria-hidden="true" />
    <p class="min-w-0 py-2 max-sm:flex-1 [overflow-wrap:anywhere]" :role="action ? undefined : 'status'">
      <a v-if="href" :href="href" class="underline underline-offset-4" @click="open">{{ text }}</a>
      <template v-else>{{ text }}</template>
    </p>
    <button v-if="action" type="button" class="state-layer flex min-h-11 shrink-0 items-center rounded-full px-3 font-semibold underline underline-offset-4" @click="emit('act')">{{ action }}</button>
    <button v-if="hideLabel" type="button" class="state-layer grid size-11 shrink-0 place-items-center rounded-full" :aria-label="hideLabel" :title="hideLabel" @click="emit('hide')">
      <X class="size-4" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import type { Component } from "vue";
import { isPlainClick } from "../lib/navigation";

/** `href`: the text itself leads there. `action`: a button beside it. Without `hideLabel` it stays until its cause is gone. */
defineProps<{ text: string; icon?: Component; href?: string; action?: string; hideLabel?: string }>();
const emit = defineEmits<{ act: []; hide: [] }>();

function open(event: MouseEvent): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("act");
}
</script>
