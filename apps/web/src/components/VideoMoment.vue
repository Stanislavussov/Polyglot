<template>
  <!-- Where a phrase is said in the video: opens it there, so the phrase is heard in context. -->
  <a :href="link.href" :target="link.newTab ? '_blank' : undefined" rel="noopener noreferrer" class="btn-card" :aria-label="label" :title="label">
    <Play class="size-4 shrink-0" aria-hidden="true" />{{ clockTime(seconds) }}
  </a>
</template>

<script setup lang="ts">
import { Play } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { clockTime } from "../lib/video-format";
import { youtubeLink } from "../lib/youtube-link";

const props = defineProps<{ url: string; seconds: number }>();

// The stored second is the start of a caption line that may lag the speech, so it opens a little before, as the bot does.
const LEAD_SECONDS = 3;

const link = computed(() => youtubeLink(props.url, navigator.userAgent, Math.max(0, props.seconds - LEAD_SECONDS)));
const label = computed(() => t("web.learn.videos.listenAt", { time: clockTime(props.seconds) }));
</script>
