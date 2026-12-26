<template>
  <!-- A screen of the way in, before the first plan. Nothing has to be chosen: the button leads on either way. -->
  <article class="card" aria-labelledby="path-topics">
    <h2 id="path-topics" tabindex="-1" class="mb-2 text-2xl font-semibold outline-none">{{ t("web.path.topics.title") }}</h2>
    <TopicPicker />
    <div class="page-action mt-6 flex">
      <button type="button" class="btn-primary" @click="emit('next')">{{ t("web.path.result.next") }}</button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import TopicPicker from "./TopicPicker.vue";

const emit = defineEmits<{ next: [] }>();
</script>
