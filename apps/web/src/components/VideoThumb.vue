<template>
  <!-- The icon shows until the preview loads, and stays when YouTube is blocked or the video is gone. -->
  <div class="relative grid aspect-video place-items-center overflow-hidden rounded-2xl bg-surface-muted text-ink-muted">
    <Play class="size-8" aria-hidden="true" />
    <img
      v-if="videoId && !failed"
      :src="`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`"
      alt=""
      loading="lazy"
      referrerpolicy="no-referrer"
      class="absolute inset-0 size-full object-cover"
      @error="failed = true"
    />
    <span v-if="length" class="absolute bottom-2 right-2 rounded-lg bg-black/80 px-2 py-0.5 text-sm font-medium text-white">
      <span class="sr-only">{{ t("web.learn.videos.duration") }}: </span>{{ length }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { Play } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { videoLength } from "../lib/video-format";

const props = defineProps<{ videoId: string | null; durationSeconds?: number | null }>();

const failed = ref(false);
watch(() => props.videoId, () => {
  failed.value = false;
});
const length = computed(() => videoLength(props.durationSeconds ?? null));
</script>
