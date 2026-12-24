<template>
  <section>
    <BackLink href="/learn/" :label="t('web.learn.back')" />
    <h1 class="page-title mt-4">{{ t("web.learn.hub.group.play") }}</h1>
    <LearnTiles :modes="games" pictures />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { t } from "../lib/i18n";
import { learnModes } from "../lib/learn-modes";
import { useLearnFeatures } from "../lib/use-learn-features";
import BackLink from "./BackLink.vue";
import LearnTiles from "./LearnTiles.vue";

const features = useLearnFeatures();
const games = computed(() => learnModes(features.value).find((group) => group.key === "play")?.modes ?? []);
</script>
