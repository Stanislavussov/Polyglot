<template>
  <component :is="as" class="card flex flex-col gap-4 sm:flex-row">
    <VideoThumb class="w-full shrink-0 self-start sm:w-56" :video-id="videoId" :duration-seconds="durationSeconds" />
    <div class="flex min-w-0 flex-1 flex-col gap-3">
      <div class="space-y-1">
        <component :is="heading" class="text-xl font-semibold [overflow-wrap:anywhere]">{{ title }}</component>
        <p v-if="channel" class="flex items-center gap-2 text-base">
          <img
            v-if="avatarUrl && !avatarFailed"
            :src="avatarUrl"
            alt=""
            loading="lazy"
            referrerpolicy="no-referrer"
            class="size-6 shrink-0 rounded-full bg-surface-muted object-cover"
            @error="avatarFailed = true"
          />
          <span class="min-w-0 [overflow-wrap:anywhere]">{{ channel }}</span>
        </p>
        <p v-if="meta" class="text-sm text-ink-muted">{{ meta }}</p>
      </div>
      <!-- Right-handed thumb zone: the actions sit under the text, flush right. -->
      <div class="mt-auto flex flex-wrap justify-end gap-2">
        <slot />
      </div>
    </div>
  </component>
</template>

<script setup lang="ts">
import { ref } from "vue";
import VideoThumb from "./VideoThumb.vue";

withDefaults(
  defineProps<{
    title: string;
    videoId: string | null;
    channel?: string | null;
    avatarUrl?: string | null;
    durationSeconds?: number | null;
    meta?: string | null;
    as?: string;
    heading?: string;
  }>(),
  { as: "li", heading: "p" },
);
const avatarFailed = ref(false);
</script>
