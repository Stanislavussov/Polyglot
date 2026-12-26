<template>
  <!-- The level just found, and what the plan is made from. Both have an answer already, so one press is enough. -->
  <ClimbCard :plan="plan" aria-labelledby="path-level">
    <template v-if="!inSheet" #over><PathNote ref="own" :note="plan.note" @save="(note) => emit('save', { lang, note })" /></template>
    <h2 id="path-level" tabindex="-1" class="text-2xl font-semibold outline-none">{{ level.title }}</h2>
    <p class="mt-2 text-base">{{ level.text }}</p>
    <PathPace class="mt-6" :lang="lang" :plan="plan" @save="emit('save', $event)" @reload="emit('reload')" />
    <!-- Offered once, on setting out; later the picture is the way to it. -->
    <button v-if="!inSheet && !plan.note" type="button" class="mt-3 inline-flex min-h-11 items-center text-base text-ink-muted underline underline-offset-4 hover:text-ink" @click="own?.open()">{{ t("web.path.note.title") }}</button>
    <div class="page-action mt-6 flex">
      <button type="button" class="btn-primary" @click="emit('next')">{{ t(client.studyWay.topics().length > 0 ? "web.path.result.next" : "web.rules.next") }}</button>
    </div>
  </ClimbCard>
</template>

<script setup lang="ts">
import { useTemplateRef } from "vue";
import { t } from "../vue/i18n";
import { client } from "../vue/client";
import type { LevelSummary, PathPatch, PathPlan } from "../lib/types";
import ClimbCard from "./ClimbCard.vue";
import PathNote from "./PathNote.vue";
import PathPace from "./PathPace.vue";

/** `inSheet`: there it would be a sheet over a sheet. */
defineProps<{ lang: string; level: LevelSummary; plan: PathPlan; inSheet?: boolean }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: []; next: [] }>();

const own = useTemplateRef<InstanceType<typeof PathNote>>("own");
</script>
