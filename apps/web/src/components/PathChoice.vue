<template>
  <ClimbCard aria-labelledby="path-choice">
    <h2 id="path-choice" class="text-2xl font-semibold">{{ t("web.path.choice.title") }}</h2>
    <ol class="mt-4 space-y-3">
      <li v-for="(part, index) in PARTS" :key="part" class="flex items-center gap-3 text-base font-semibold">
        <span class="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-fg" aria-hidden="true">{{ index + 1 }}</span>
        <span class="min-w-0">{{ t(`web.path.choice.${part}`) }}</span>
      </li>
    </ol>
    <template v-if="!declined">
      <p class="mt-5 text-base text-ink-muted">{{ t("web.path.choice.text") }}</p>
      <button type="button" class="btn-secondary mt-3" @click="emit('choose', false)">{{ t("web.path.choice.free") }}</button>
    </template>
    <div class="page-action mt-6 flex">
      <button type="button" class="btn-primary" @click="emit('choose', true)">{{ t("web.path.choice.follow") }}</button>
    </div>
  </ClimbCard>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import ClimbCard from "./ClimbCard.vue";

const PARTS = ["level", "goal", "day"] as const;

/** `declined`: the learner studies without the Ascent already, so only the way back is offered. */
defineProps<{ declined: boolean }>();
const emit = defineEmits<{ choose: [on: boolean] }>();
</script>
