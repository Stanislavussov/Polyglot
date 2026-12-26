<template>
  <section class="space-y-4">
    <BackLink v-if="followsPath" href="/path/" :label="t(pathTitle)" />
    <h1 class="page-title">{{ t("web.nav.progress") }}</h1>
    <!-- The one lasting way in for whoever studies without a plan: the invitation on the start page can be put away. Above the figures, whose height is not known at first. -->
    <RouteOffer v-if="me && hasPlan && !followsPath" lasting />
    <DoneSoFar v-if="me" />
  </section>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import { me } from "../lib/me-store";
import { followsPath, hasPlan, pathTitle } from "../lib/path-choice";
import BackLink from "./BackLink.vue";
import DoneSoFar from "./DoneSoFar.vue";
import RouteOffer from "./RouteOffer.vue";
</script>
