<template>
  <!-- A quiet opinion beside the real actions: a line icon without a button's fill; a given like is lightly filled in. -->
  <button
    type="button"
    :class="['state-layer grid size-11 shrink-0 place-items-center rounded-full', liked ? 'text-ink' : 'text-ink-muted']"
    :aria-pressed="liked"
    :aria-label="t('web.learn.videos.like.button', { name })"
    :title="t('web.learn.videos.like.button', { name })"
    @click="likes.toggle(id, known)"
  >
    <ThumbsUp class="size-5" :stroke-width="1.75" :fill="liked ? 'currentColor' : 'none'" fill-opacity="0.3" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { ThumbsUp } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../vue/i18n";
import { client } from "../vue/client";

/** `id`: YouTube's own; `known`: what the server told; `name`: what is liked, for a screen reader. */
const props = defineProps<{ id: string; known: boolean; name: string }>();

const { likes } = client;
const liked = computed(() => likes.isLiked(props.id, props.known));
</script>
