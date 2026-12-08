<template>
  <!-- Phones show the icon alone, like ActionBar; the name stays for screen readers and the tooltip. -->
  <a :href="url" target="_blank" rel="noopener noreferrer" class="btn-secondary shrink-0" :title="t('web.learn.videos.openOnYouTube')">
    <ExternalLink class="size-5" aria-hidden="true" />
    <span class="sr-only sm:not-sr-only">{{ t("web.learn.videos.openOnYouTube") }}</span>
  </a>
</template>

<script setup lang="ts">
import { ExternalLink } from "lucide-vue-next";
import { t } from "../lib/i18n";

defineProps<{ url: string }>();
</script>
