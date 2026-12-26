<template>
  <button type="button" class="btn-icon" :aria-label="label" :title="label" :aria-busy="loading" @click="play">
    <LoaderCircle v-if="loading" class="size-4 animate-spin" aria-hidden="true" />
    <Volume2 v-else class="size-4" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { LoaderCircle, Volume2 } from "lucide-vue-next";
import { ref } from "vue";
import { talkApi } from "../platform/talk-api";

const props = defineProps<{ voice: string; lang?: string; label: string }>();
const emit = defineEmits<{ failed: [] }>();

// One clip per voice and language for the whole visit: replaying never asks the server again.
const urls = new Map<string, string>();
let playing: HTMLAudioElement | null = null;

const loading = ref(false);

async function play(): Promise<void> {
  if (loading.value) return;
  loading.value = true;
  try {
    const key = `${props.voice}:${props.lang ?? ""}`;
    let url = urls.get(key);
    if (!url) {
      url = URL.createObjectURL(await talkApi.voiceSample(props.voice, props.lang));
      urls.set(key, url);
    }
    // Two voices at once tell the learner nothing: a new sample stops the one before it.
    playing?.pause();
    playing = new Audio(url);
    await playing.play();
  } catch {
    emit("failed");
  } finally {
    loading.value = false;
  }
}
</script>
