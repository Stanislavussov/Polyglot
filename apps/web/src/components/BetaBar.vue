<template>
  <button
    type="button"
    class="state-layer flex min-h-11 w-full flex-wrap items-center justify-center gap-x-2 bg-primary-soft px-4 py-2 text-sm text-primary-soft-fg"
    aria-haspopup="dialog"
    @click="reportOpen = true"
  >
    <span class="font-semibold">{{ t("web.beta.label") }}</span>
    <span class="underline underline-offset-4">{{ t("web.beta.help") }}</span>
  </button>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";
import { reportOpen } from "../lib/report-form";
</script>
