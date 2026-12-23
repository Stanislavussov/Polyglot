<template>
  <div class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
    <div :class="['flex items-center gap-2 rounded-2xl bg-primary-soft py-1 pr-1 text-sm text-primary-soft-fg', offer ? 'pl-1' : 'pl-4']">
      <span v-if="offer" class="flex min-w-0 flex-1">
        <button type="button" class="btn-primary -my-1 !min-h-9 max-w-full !px-3 !py-0" @click="emit('open')">
          <Download class="size-5 shrink-0" aria-hidden="true" /><span class="truncate">{{ text }}</span>
        </button>
      </span>
      <a v-else href="/progress/" class="min-w-0 flex-1 break-words py-1 hover:underline" @click.prevent="emit('open')">{{ text }}</a>
      <button
        type="button"
        class="-my-1.5 grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface"
        :aria-label="hideLabel"
        :title="hideLabel"
        @click="emit('hide')"
      >
        <X class="size-4" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Download, X } from "lucide-vue-next";

// The one strip above a page. Shown only when there is news: a gift just earned (a link), or an `offer`, drawn as a button.
defineProps<{ text: string; hideLabel: string; offer?: boolean }>();
const emit = defineEmits<{ open: []; hide: [] }>();
</script>
