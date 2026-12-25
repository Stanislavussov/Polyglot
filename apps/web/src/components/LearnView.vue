<template>
  <section>
    <h1 class="page-title">{{ t("web.nav.learn") }}</h1>

    <div v-for="group in groups" :key="group.key" class="mt-8">
      <h2 class="text-2xl font-semibold">{{ t(`web.learn.hub.group.${group.key}`) }}</h2>
      <LearnTiles :modes="group.modes" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { t } from "../lib/i18n";
import { activityGroups } from "../lib/learn-modes";
import { useLearnFeatures } from "../lib/use-learn-features";
import LearnTiles from "./LearnTiles.vue";

const features = useLearnFeatures();
const groups = computed(() => activityGroups(features.value));
</script>
