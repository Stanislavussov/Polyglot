<template>
  <section>
    <h1 class="page-title">{{ t("web.learn.hub.group.play") }}</h1>
    <LearnTiles :modes="modes" :notes="notes" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { t } from "../vue/i18n";
import { games } from "../lib/learn-modes";
import { createOwnWords } from "../client/own-words";
import { useLearnFeatures } from "../vue/use-learn-features";
import { useScreen } from "../vue/use-screen";
import LearnTiles from "./LearnTiles.vue";

const features = useLearnFeatures();
const modes = computed(() => games(features.value));
const own = useScreen(createOwnWords);
/** The others have phrases of their own. */
const notes = computed(() => ({ snake: own.line(), feed: own.line(), explain: own.line() }));
onMounted(own.load);
</script>
