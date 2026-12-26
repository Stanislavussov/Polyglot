<template>
  <li>
    <a :href="skillHref(lang, skill.id)" class="state-layer -mx-2 flex min-h-11 items-center gap-3 rounded-2xl px-2 py-2 text-base" @click="emit('open', $event, skill.id)">
      <StepMark :done="skill.done" />
      <span :class="['min-w-0 flex-1', skill.done && 'text-ink-muted']">{{ skill.title }}<span v-if="skill.done" class="sr-only"> – {{ t("web.path.done") }}</span></span>
      <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
    </a>
  </li>
</template>

<script setup lang="ts">
import { ChevronRight } from "lucide-vue-next";
import { t } from "../lib/i18n";
import { skillHref } from "../lib/path-stage";
import type { PathSkill } from "../lib/types";
import StepMark from "./StepMark.vue";

defineProps<{ lang: string; skill: PathSkill }>();
const emit = defineEmits<{ open: [event: MouseEvent, id: string] }>();
</script>
