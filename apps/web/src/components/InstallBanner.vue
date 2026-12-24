<template>
  <!-- As wide as its words: one pill that installs, with its cross inside. -->
  <div class="mx-auto flex max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
    <div class="flex min-w-0 items-center rounded-3xl bg-surface p-1">
      <button
        type="button"
        class="state-layer flex min-h-11 min-w-0 items-center gap-3 rounded-[1.375rem] py-1 pl-1.5 pr-3 text-left text-sm font-semibold text-primary"
        @click="emit('install')"
      >
        <img src="/icon-192.png" alt="" class="size-9 shrink-0 rounded-full" />
        <span class="min-w-0">{{ t("web.pwa.installTitle") }}</span>
      </button>
      <button
        type="button"
        class="state-layer grid size-11 shrink-0 place-items-center rounded-full text-ink-muted"
        :aria-label="t('web.install.later')"
        :title="t('web.install.later')"
        @click="emit('later')"
      >
        <X class="size-5" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { t } from "../lib/i18n";

const emit = defineEmits<{ install: []; later: [] }>();
</script>
