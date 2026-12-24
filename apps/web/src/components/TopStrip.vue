<template>
  <div class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
    <div class="flex items-center gap-2 rounded-2xl bg-primary-soft py-1 pl-4 pr-1 text-sm text-primary-soft-fg">
      <a :href="href" class="min-w-0 flex-1 break-words py-1 hover:underline" @click.prevent="emit('open')">{{ text }}</a>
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
import { X } from "lucide-vue-next";

// News above a page, shown only when there is any: a gift or a reward just earned, an account with one way in.
defineProps<{ text: string; href: string; hideLabel: string }>();
const emit = defineEmits<{ open: []; hide: [] }>();
</script>
