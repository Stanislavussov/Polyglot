<template>
  <span :class="['grid size-11 shrink-0 place-items-center rounded-2xl', HUE_SOFT.violet]" aria-hidden="true">
    <component :is="(slug && TOPIC_ICONS[slug]) || WandSparkles" class="size-6" />
  </span>
</template>

<script setup lang="ts">
import { WandSparkles } from "lucide-vue-next";
import { HUE_SOFT } from "../lib/hues";
import { TOPIC_ICONS } from "../vue/topic-icons";

defineProps<{ slug: string | undefined }>();
</script>
