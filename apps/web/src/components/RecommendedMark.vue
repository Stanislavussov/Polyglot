<template>
  <span class="flex items-center gap-1.5 text-sm text-ink-muted">
    <Star class="size-4 shrink-0 fill-current" aria-hidden="true" />{{ t("web.learn.videos.recommended") }}
  </span>
</template>

<script setup lang="ts">
import { Star } from "lucide-vue-next";
import { t } from "../lib/i18n";
</script>
