<template>
  <!-- The level just found, and what the plan is made from. Both have an answer already, so one press is enough. -->
  <ClimbCard :plan="plan" aria-labelledby="path-level">
    <h2 id="path-level" tabindex="-1" class="text-2xl font-semibold outline-none">{{ level.title }}</h2>
    <p class="mt-2 text-base">{{ level.text }}</p>
    <PathPace class="mt-6" :lang="lang" :plan="plan" @save="emit('save', $event)" @reload="emit('reload')" />
    <div class="page-action mt-6 flex">
      <button type="button" class="btn-primary" @click="emit('next')">{{ t(myTopics.length > 0 ? "web.path.result.next" : "web.rules.next") }}</button>
    </div>
  </ClimbCard>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import { myTopics } from "../lib/path-topics";
import type { LevelSummary, PathPatch, PathPlan } from "../lib/types";
import ClimbCard from "./ClimbCard.vue";
import PathPace from "./PathPace.vue";

defineProps<{ lang: string; level: LevelSummary; plan: PathPlan }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: []; next: [] }>();
</script>
