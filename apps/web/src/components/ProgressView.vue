<template>
  <section class="space-y-4">
    <BackLink v-if="hasPlan" href="/path/" :label="t('web.learn.hub.path.title')" />
    <h1 class="page-title">{{ t("web.nav.progress") }}</h1>
    <DoneSoFar v-if="me" />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { t } from "../lib/i18n";
import { me } from "../lib/me-store";
import { featureAccess } from "../lib/paid-features";
import BackLink from "./BackLink.vue";
import DoneSoFar from "./DoneSoFar.vue";

const hasPlan = computed(() => featureAccess("path") === "ok");
</script>
