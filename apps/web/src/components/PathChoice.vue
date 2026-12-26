<template>
  <article class="card" aria-labelledby="path-choice">
    <h2 id="path-choice" class="text-2xl font-semibold">{{ t("web.path.choice.title") }}</h2>
    <p class="mt-2 text-base text-ink-muted">{{ t("web.path.choice.text") }}</p>
    <div class="mt-4 flex flex-wrap gap-3">
      <button type="button" class="btn-primary" @click="emit('choose', true)">{{ t("web.path.choice.follow") }}</button>
      <button v-if="!declined" type="button" class="btn-secondary" @click="emit('choose', false)">{{ t("web.path.choice.free") }}</button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";

/** `declined`: the learner studies without the Path already, so only the way back is offered. */
defineProps<{ declined: boolean }>();
const emit = defineEmits<{ choose: [on: boolean] }>();
</script>
