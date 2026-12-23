<template>
  <!-- A person by their monster and nickname, with what can be done about them on the right. -->
  <li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
    <span class="grid size-12 shrink-0 place-items-center rounded-full bg-surface-muted"><MonsterFigure :monster="monster" class="size-8" /></span>
    <span class="min-w-0 flex-1 basis-32 break-words text-base font-semibold">{{ nickname }}</span>
    <span class="ml-auto flex flex-wrap items-center gap-2"><slot /></span>
  </li>
</template>

<script setup lang="ts">
import type { Monster } from "@polyglot/core/learner-profile";
import MonsterFigure from "./MonsterFigure.vue";

defineProps<{ nickname: string; monster: Monster }>();
</script>
