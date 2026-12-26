<template>
  <figure class="space-y-2">
    <!-- The description is read out: whoever does not see the picture has nothing else to describe.
         The width is worked out (under half of the screen's height, so the task and the box are in sight): with "auto" there is no box until the file comes. -->
    <img
      :src="`/memes/${meme.id}.webp`"
      :alt="meme.shows"
      lang="en"
      :width="meme.width"
      :height="meme.height"
      :style="{ width: `min(100%, ${meme.width}px, max(16rem, 45dvh) * ${meme.width / meme.height})` }"
      class="mx-auto h-auto rounded-2xl"
    />
    <!-- The licences ask for the author, the licence and the source beside the picture. -->
    <figcaption class="text-center text-sm text-ink-muted [overflow-wrap:anywhere]">
      <a :href="meme.source" target="_blank" rel="noopener" lang="en" class="underline underline-offset-4 hover:text-ink">{{ meme.author }}</a>
      ·
      <a v-if="meme.licenseUrl" :href="meme.licenseUrl" target="_blank" rel="noopener license" lang="en" class="underline underline-offset-4 hover:text-ink">{{ meme.license }}</a>
      <span v-else lang="en">{{ meme.license }}</span>
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
import type { Meme } from "@polyglot/core/meme-talk";

defineProps<{ meme: Meme }>();
</script>
