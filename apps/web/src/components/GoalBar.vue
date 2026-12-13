<template>
  <div class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
    <div class="flex items-center gap-2 rounded-xl bg-primary-soft py-1 pl-4 pr-1 text-sm text-primary-soft-fg">
      <a v-if="href" :href="href" class="min-w-0 flex-1 truncate hover:underline" data-early-goal-text @click.prevent="emit('open')">{{ text }}</a>
      <button v-else type="button" class="min-h-9 min-w-0 flex-1 truncate text-left hover:underline" @click="emit('open')">{{ text }}</button>
      <button
        type="button"
        class="-my-1.5 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-surface"
        :aria-label="hideLabel ?? t('web.progress.barHide')"
        :title="hideLabel ?? t('web.progress.barHide')"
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

// The one strip above every page: the next progress step by default, or another notice that outranks it (the install offer).
withDefaults(defineProps<{ text: string; href?: string | null; hideLabel?: string }>(), { href: "/progress/", hideLabel: undefined });
const emit = defineEmits<{ open: []; hide: [] }>();
</script>
