<template>
  <!-- A person by their monster and nickname, with what can be done about them on the right. With `href` the person
       opens a page of their own, and `note` says what waits there. -->
  <li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
    <component
      :is="href ? 'a' : 'span'"
      :href="href"
      :class="['flex min-w-0 flex-1 basis-44 items-center gap-3', href && 'state-layer -my-1 -ml-2 rounded-2xl py-1 pl-2 pr-3']"
    >
      <span class="grid size-12 shrink-0 place-items-center rounded-full bg-surface-muted"><MonsterFigure :monster="monster" class="size-8" /></span>
      <span class="min-w-0 flex-1">
        <span class="block break-words text-base font-semibold">{{ nickname }}</span>
        <span v-if="note" :class="['block text-sm', fresh ? 'font-semibold text-primary-text' : 'text-ink-muted']">{{ note }}</span>
      </span>
      <ChevronRight v-if="href" class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
    </component>
    <span class="ml-auto flex flex-wrap items-center gap-2"><slot /></span>
  </li>
</template>

<script setup lang="ts">
import type { Monster } from "@polyglot/core/learner-profile";
import { ChevronRight } from "lucide-vue-next";
import MonsterFigure from "./MonsterFigure.vue";

defineProps<{ nickname: string; monster: Monster; href?: string; note?: string; fresh?: boolean }>();
</script>
