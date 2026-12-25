<template>
  <VideoCard
    :title="video.title"
    :video-id="video.videoId"
    :channel="video.channel"
    :avatar-url="video.channelAvatarUrl"
    :duration-seconds="video.durationSeconds"
    :meta="video.views === null ? null : t('web.learn.videos.views', { count: shortCount(video.views, lang) })"
  >
    <YouTubeLink :url="video.url" />
    <button type="button" class="btn-primary" :disabled="busy" @click="emit('choose')">{{ t("web.learn.videos.creators.choose") }}</button>
  </VideoCard>
</template>

<script setup lang="ts">
import { lang, t } from "../lib/i18n";
import type { FoundVideo } from "../lib/learn-api";
import { shortCount } from "../lib/video-format";
import VideoCard from "./VideoCard.vue";
import YouTubeLink from "./YouTubeLink.vue";

defineProps<{ video: FoundVideo; busy: boolean }>();
const emit = defineEmits<{ choose: [] }>();
</script>
