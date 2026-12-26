<template>
  <VideoCard
    :title="video.title"
    :video-id="video.videoId"
    :channel="video.channel"
    :avatar-url="video.channelAvatarUrl"
    :duration-seconds="video.durationSeconds"
    :title-lang="titleLang"
    :recommended="video.recommended || isLiked(video.videoId, video.liked)"
    :meta="video.views === null ? null : t('web.learn.videos.views', { count: shortCount(video.views, lang) })"
  >
    <LikeButton class="-ml-3 mr-auto" :id="video.videoId" :known="video.liked" :name="video.title" />
    <YouTubeLink :url="video.url" />
    <button type="button" class="btn-primary" :disabled="busy" @click="emit('choose')">{{ t("web.learn.videos.creators.choose") }}</button>
  </VideoCard>
</template>

<script setup lang="ts">
import { lang, t } from "../vue/i18n";
import type { FoundVideo } from "../lib/learn-types";
import { client } from "../vue/client";
import { shortCount } from "../lib/video-format";
import LikeButton from "./LikeButton.vue";
import VideoCard from "./VideoCard.vue";
import YouTubeLink from "./YouTubeLink.vue";

const { isLiked } = client.likes;

defineProps<{ video: FoundVideo; titleLang: string; busy: boolean }>();
const emit = defineEmits<{ choose: [] }>();
</script>
