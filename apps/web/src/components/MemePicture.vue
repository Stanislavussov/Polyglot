<template>
  <!-- Light paper with black words over the picture, as memes are, in the dark theme too. The words are text, not a drawing:
       they are what is being learnt, and a screen reader reads them. -->
  <figure lang="en" class="picture meme overflow-hidden rounded-2xl text-xl font-semibold">
    <figcaption v-if="meme.title" class="p-4 sm:p-5"><MemeCaption :text="meme.title" :phrase="meme.marked" /></figcaption>

    <ul v-if="meme.layout === 'choice'">
      <li v-for="(shot, index) in meme.shots" :key="index" :class="['grid grid-cols-[2fr_3fr]', index > 0 && 'rule']">
        <!-- As tall as its words, however many lines they take. -->
        <div class="relative"><MemeShot class="absolute inset-0" :shot="shot" /></div>
        <p class="flex min-h-32 items-center p-4 sm:min-h-44 sm:p-5"><MemeCaption :text="shot.text ?? ''" :phrase="meme.marked" /></p>
      </li>
    </ul>

    <ul v-else-if="meme.layout === 'pair'" class="grid grid-cols-2 gap-x-1">
      <li v-for="(shot, index) in meme.shots" :key="index">
        <div class="aspect-square max-h-72 w-full"><MemeShot :shot="shot" /></div>
        <p class="p-3 text-base sm:p-4 sm:text-xl"><MemeCaption :text="shot.text ?? ''" :phrase="meme.marked" /></p>
      </li>
    </ul>

    <template v-else>
      <ul v-if="meme.lines" class="space-y-3 p-4 sm:p-5">
        <li v-for="line in meme.lines" :key="line.who">
          <p class="who text-sm font-medium">{{ line.who }}:</p>
          <p><MemeCaption :text="line.text" :phrase="meme.marked" /></p>
        </li>
      </ul>
      <div v-for="(shot, index) in meme.shots" :key="index" class="aspect-[8/5] max-h-80 w-full"><MemeShot :shot="shot" /></div>
    </template>
  </figure>
</template>

<script setup lang="ts">
import type { Meme } from "@polyglot/core/memes";
import MemeCaption from "./MemeCaption.vue";
import MemeShot from "./MemeShot.vue";

defineProps<{ meme: Meme }>();
</script>

<style scoped src="../styles/picture.css"></style>
<style scoped>
.meme {
  background: var(--paper);
  color: var(--color-monster-pupil);
}
.who {
  color: color-mix(in srgb, var(--color-monster-pupil) 75%, var(--paper));
}
.rule {
  border-top: 4px solid var(--paper);
}
</style>
