<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.learn.back')" />
    <MentorChat id="mentor-question">
      <template #title>
        <h1 class="page-title">{{ t("web.learn.mentor") }}</h1>
      </template>
    </MentorChat>
  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { t } from "../lib/i18n";
import MentorChat from "./MentorChat.vue";
</script>
