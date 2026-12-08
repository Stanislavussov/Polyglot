<template>
  <div class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
    <div class="flex items-center gap-2 rounded-full bg-primary-soft py-1 pl-4 pr-1 text-sm text-primary-soft-fg">
      <a href="/progress/" class="min-w-0 flex-1 truncate hover:underline" data-early-goal-text @click.prevent="emit('open')">{{ text }}</a>
      <button
        type="button"
        class="-my-1.5 grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface"
        :aria-label="t('web.progress.barHide')"
        :title="t('web.progress.barHide')"
        @click="emit('hide')"
      >
        <X class="size-4" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { t } from "../lib/i18n";

defineProps<{ text: string }>();
const emit = defineEmits<{ open: []; hide: [] }>();
</script>
