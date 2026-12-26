<template>
  <section>
    <h1 class="page-title">{{ t("web.learn.hub.group.play") }}</h1>
    <LearnTiles :modes="modes" :notes="notes" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { t } from "../lib/i18n";
import { games } from "../lib/learn-modes";
import { useOwnWords } from "../lib/own-words";
import { useLearnFeatures } from "../lib/use-learn-features";
import LearnTiles from "./LearnTiles.vue";

const features = useLearnFeatures();
const modes = computed(() => games(features.value));
const { line, load } = useOwnWords();
/** The others have phrases of their own. */
const notes = computed(() => ({ snake: line.value, feed: line.value, explain: line.value }));
onMounted(load);
</script>
