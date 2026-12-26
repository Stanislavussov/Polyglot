<template>
  <!-- The logo beside the app's name: the learner's own monster once they built one. -->
  <svg v-if="ownMonster" viewBox="0 0 64 64" class="shrink-0" aria-hidden="true" v-html="drawMonsterIcon(ownMonster)" />
  <img v-else src="/favicon.svg" alt="" class="shrink-0 rounded-lg" :data-prerendered="PRERENDERED" />
</template>

<script setup lang="ts">
import { drawMonsterIcon } from "../lib/monster-icon";
import { ownMonster } from "../vue/own-monster";
import { PRERENDERED } from "../lib/prerendered";
</script>
