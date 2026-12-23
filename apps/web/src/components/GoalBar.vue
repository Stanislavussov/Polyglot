<template>
  <div class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
    <div :class="['flex items-center gap-2 rounded-2xl bg-primary-soft py-1 pr-1 text-sm text-primary-soft-fg', href ? 'pl-4' : 'pl-1']">
      <a v-if="href" :href="href" class="min-w-0 flex-1 truncate hover:underline" data-early-goal-text @click.prevent="emit('open')">{{ text }}</a>
      <!-- An offer is a real button, kept inside the bar's height (the -my-1) so it replaces the goal without a jump. -->
      <span v-else class="flex min-w-0 flex-1">
        <button type="button" class="btn-primary -my-1 !min-h-9 max-w-full !px-3 !py-0" @click="emit('open')">
          <Download class="size-5 shrink-0" aria-hidden="true" /><span class="truncate">{{ text }}</span>
        </button>
      </span>
      <button
        type="button"
        class="-my-1.5 grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface"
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
import { Download, X } from "lucide-vue-next";
import { t } from "../lib/i18n";

// The one strip above every page: the next progress step (a link), or an offer that outranks it, drawn as a button.
withDefaults(defineProps<{ text: string; href?: string | null; hideLabel?: string }>(), { href: "/progress/", hideLabel: undefined });
const emit = defineEmits<{ open: []; hide: [] }>();
</script>
