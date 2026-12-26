<template>
  <!-- A short route walked to its end: what was done on it by name, no figures, and one way on. -->
  <ClimbCard :plan="plan" aria-labelledby="path-over">
    <h2 id="path-over" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.short.over") }}</h2>
    <p v-if="hasAscent" class="mt-2 text-base">{{ t("web.short.overText") }}</p>
    <ul v-if="plan.short?.practised.length" class="mt-4 space-y-3">
      <li v-for="{ id, title } in plan.short.practised" :key="id" class="flex items-start gap-3 text-base">
        <ListMark :icon="SKILL_ICON[id] ?? Flag" now /><span class="min-w-0">{{ title }}</span>
      </li>
    </ul>
    <a href="/path/history/" class="mt-3 inline-flex min-h-11 items-center text-base text-ink-muted underline underline-offset-4 hover:text-ink">{{ t("web.path.history.title") }}</a>
    <!-- Without the Ascent the next route is the way on, and a rest from plans the other one. -->
    <div class="mt-3"><button type="button" class="btn-secondary" @click="hasAscent ? emit('again') : emit('free')">{{ t(hasAscent ? "web.short.again" : "web.path.choice.free") }}</button></div>
    <div class="page-action mt-6 flex">
      <button type="button" class="btn-primary" @click="hasAscent ? emit('ascent') : emit('again')">{{ t(hasAscent ? "web.short.goOn" : "web.short.again") }}</button>
    </div>
  </ClimbCard>
</template>

<script setup lang="ts">
import { Flag } from "lucide-vue-next";
import { t } from "../lib/i18n";
import { hasAscent } from "../lib/path-choice";
import { SKILL_ICON } from "../lib/path-icons";
import type { PathPlan } from "../lib/types";
import ClimbCard from "./ClimbCard.vue";
import ListMark from "./ListMark.vue";

defineProps<{ plan: PathPlan }>();
const emit = defineEmits<{ ascent: []; again: []; free: [] }>();
</script>
