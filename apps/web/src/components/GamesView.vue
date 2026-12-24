<template>
  <section>
    <h1 class="page-title">{{ t("web.learn.hub.group.play") }}</h1>
    <LearnTiles :modes="modes" />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { t } from "../lib/i18n";
import { games } from "../lib/learn-modes";
import { useLearnFeatures } from "../lib/use-learn-features";
import LearnTiles from "./LearnTiles.vue";

const features = useLearnFeatures();
const modes = computed(() => games(features.value));
</script>
