<template>
  <svg
    :viewBox="ownMonster ? '4 -4 56 60' : '8 6 48 46'"
    class="overflow-visible text-primary"
    fill="currentColor"
    aria-hidden="true"
    :data-prerendered="PRERENDERED"
  >
    <MonsterBody />
  </svg>
</template>

<script setup lang="ts">
import { PRERENDERED } from "../lib/prerendered";
import { ownMonster } from "../lib/own-monster";
import MonsterBody from "./MonsterBody.vue";
</script>
