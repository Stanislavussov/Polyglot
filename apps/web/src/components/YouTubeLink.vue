<template>
  <!-- Phones and upright tablets show the logo alone, the long name would not fit beside a preview; it stays for screen readers and the tooltip. -->
  <a
    :href="link.href"
    :target="link.newTab ? '_blank' : undefined"
    rel="noopener noreferrer"
    class="btn-secondary shrink-0"
    :aria-label="t('web.learn.videos.openOnYouTube')"
    :title="t('web.learn.videos.openOnYouTube')"
  >
    <YouTubeLogo class="size-6 shrink-0" />
    <span class="hidden lg:inline" aria-hidden="true">{{ t("web.learn.videos.openOnYouTube") }}</span>
  </a>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { t } from "../lib/i18n";
import { youtubeLink } from "../lib/youtube-link";
import YouTubeLogo from "./YouTubeLogo.vue";

const props = defineProps<{ url: string }>();

const link = computed(() => youtubeLink(props.url, navigator.userAgent));
</script>
