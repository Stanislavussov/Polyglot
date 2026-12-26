<template>
  <!-- A first step over the page the learner is on, so closing it brings them back (owner, 2026-12-25). The reminders have their own sheet. -->
  <BottomSheet :open="step !== null" :panel-class="PANEL[shown]" @close="emit('close')" @close-auto-focus="returnToFirstSteps">
    <template #title>{{ t(shown === 'path' ? pathTitle : STEP_LABEL[shown]) }}</template>
    <WelcomeView v-if="shown === 'setup'" in-sheet @done="emit('close')" />
    <PathView v-else-if="shown === 'path'" in-sheet @done="emit('close')" />
    <WordPickerView v-else-if="shown === 'pick'" in-sheet />
    <MonsterEditor v-else @saved="emit('close')" />
    <!-- Each brings its own floating bar; the cross closes. -->
    <template #footer><span /></template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { type FirstStepId, returnToFirstSteps, STEP_LABEL } from "../lib/first-steps";
import { t } from "../lib/i18n";
import { pathTitle } from "../lib/path-choice";
import BottomSheet from "./BottomSheet.vue";
import MonsterEditor from "./MonsterEditor.vue";
import PathView from "./PathView.vue";
import WelcomeView from "./WelcomeView.vue";
import WordPickerView from "./WordPickerView.vue";

type SheetStep = Exclude<FirstStepId, "reminders">;

const PANEL: Partial<Record<SheetStep, string>> = {
  monster: "lg:max-w-4xl",
  // A phone on its side: the games need the height that the page behind would show.
  setup: "[@media(max-height:480px)]:sm:!max-h-[96dvh]",
};

const props = defineProps<{ step: SheetStep | null }>();
const emit = defineEmits<{ close: [] }>();

/** Stays while the sheet slides away: without a step it would change its content on the way out. */
const shown = ref<SheetStep>(props.step ?? "monster");
watch(
  () => props.step,
  (step) => {
    if (step) shown.value = step;
  },
  { flush: "sync" },
);
</script>
