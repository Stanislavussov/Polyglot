<template>
  <section class="space-y-4">
    <a href="/learn/" class="-my-2 inline-flex min-h-11 items-center text-sm text-ink-muted hover:underline">{{ t("web.learn.back") }}</a>
    <MentorChat id="mentor-question">
      <template #title>
        <h1 class="text-2xl font-bold tracking-tight">{{ t("web.learn.mentor") }}</h1>
      </template>
    </MentorChat>
  </section>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import MentorChat from "./MentorChat.vue";
</script>
