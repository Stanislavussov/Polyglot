<template>
  <li :data-done="skill.done || undefined">
    <a :href="skillHref(lang, skill.id)" class="state-layer -mx-2 flex min-h-11 items-start gap-3 rounded-2xl px-2 py-2.5 text-base" @click="emit('open', $event, skill.id)">
      <ListMark :icon="SKILL_ICON[skill.id] ?? Flag" :done="skill.done" :now="now" />
      <span :class="['min-w-0 flex-1', skill.done ? 'text-ink-muted' : now && 'font-semibold']">{{ skill.title }}<span v-if="skill.done" class="sr-only"> – {{ t("web.path.done") }}</span></span>
      <ChevronRight class="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" />
    </a>
  </li>
</template>

<script setup lang="ts">
import { ChevronRight, Flag } from "lucide-vue-next";
import { t } from "../vue/i18n";
import { SKILL_ICON } from "../vue/path-icons";
import { skillHref } from "../lib/path-stage";
import type { PathSkill } from "../lib/types";
import ListMark from "./ListMark.vue";

/** `now`: the step the plan is at. */
defineProps<{ lang: string; skill: PathSkill; now?: boolean }>();
const emit = defineEmits<{ open: [event: MouseEvent, id: string] }>();
</script>
