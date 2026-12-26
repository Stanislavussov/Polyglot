<template>
  <!-- A thin grey line drawing, no fill: a filled one beside every word read as an advertisement. -->
  <span class="pointer-events-none grid size-4 shrink-0 place-items-center text-ink-muted">
    <Gem class="size-3.5" aria-hidden="true" />
    <span class="sr-only">{{ t("web.explore.locked") }}</span>
  </span>
</template>

<script setup lang="ts">
import { Gem } from "lucide-vue-next";
import { t } from "../vue/i18n";
</script>
