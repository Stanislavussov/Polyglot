<template>
  <section class="flex flex-1 flex-col gap-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <MentorChat id="mentor-question" class="flex-1" box-last :access="featureAccess('mentor')" @locked="showPlansFor">
      <template #title>
        <h1 class="page-title">{{ t("web.learn.mentor") }}</h1>
      </template>
    </MentorChat>
  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { t } from "../vue/i18n";
import { featureAccess, showPlansFor } from "../vue/paid-features";
import MentorChat from "./MentorChat.vue";
</script>
