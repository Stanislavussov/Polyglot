<template>
  <span class="[overflow-wrap:anywhere]">{{ parts[0] }}<mark v-if="parts[1]" class="phrase">{{ parts[1] }}</mark>{{ parts[2] }}</span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { aroundPhrase } from "../lib/memes";

/** A line of a meme with the phrase it teaches marked. */
const props = defineProps<{ text: string; phrase: string }>();
const parts = computed(() => aroundPhrase(props.text, props.phrase));
</script>

<style scoped>
/* A marker's stroke over the lower half of the letters: on the meme's own paper, the same in both themes. */
.phrase {
  background: linear-gradient(transparent 55%, var(--gold) 55%);
  color: inherit;
}
</style>
