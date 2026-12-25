<template>
  <!-- Phrases are being extracted: the monster searches and the bar moves. It stands above the video, or a phone's quick buttons would cover it. -->
  <div class="card flex flex-col items-center gap-4">
    <MonsterThinking size="lg" mood="search" />
    <p class="text-center text-base font-medium" role="status">{{ label }}</p>
    <!-- No aria-valuenow: the bar is an estimate, and a screen reader must not hear it as a measure. -->
    <div class="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-line" role="progressbar" :aria-label="label">
      <div class="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear" :style="{ width: `${progress}%` }" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { expectedProgress } from "../lib/expected-progress";
import MonsterThinking from "./MonsterThinking.vue";

/** `since`: when the work began, so coming back to the page does not start the bar over. */
const props = defineProps<{ label: string; since: string }>();

const USUAL_MS = 60_000;

const current = () => expectedProgress(Date.now() - new Date(props.since).getTime(), USUAL_MS);
const progress = ref(current());
let timer: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  timer = setInterval(() => {
    progress.value = current();
  }, 1000);
});
onBeforeUnmount(() => clearInterval(timer));
</script>
