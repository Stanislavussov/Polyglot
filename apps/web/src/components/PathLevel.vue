<template>
  <!-- Where the learner stands, by their own word or by the test: both ways in one place. -->
  <div>
    <label for="path-own-level" class="mb-2 block text-sm font-medium">{{ t("web.path.level.mine") }}</label>
    <AppSelect id="path-own-level" :model-value="level.from ?? START" :options="options" @update:model-value="choose" />
    <p class="mt-2 text-sm text-ink-muted">{{ t("web.path.level.mineHint") }}</p>
    <PathTestAgain class="mt-3" :tested="tested" :opens-at="opensAt" @test="emit('test')" />
  </div>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";
import { GOAL_LEVELS } from "../lib/learning-langs";
import type { OwnLevel, PathLanguage } from "../lib/types";
import AppSelect from "./AppSelect.vue";
import PathTestAgain from "./PathTestAgain.vue";

defineProps<{ level: NonNullable<PathLanguage["level"]>; tested: boolean; opensAt: string | null }>();
const emit = defineEmits<{ choose: [level: OwnLevel | null]; test: [] }>();

const START = "start";
const own = GOAL_LEVELS.filter((level): level is OwnLevel => level !== "C2");
const options: { value: OwnLevel | typeof START; label: string }[] = [
  { value: START, label: t("web.path.level.beginner") },
  ...own.map((level) => ({ value: level, label: `${level} · ${t(`web.level.${level}`)}` })),
];

function choose(value: OwnLevel | typeof START): void {
  emit("choose", value === START ? null : value);
}
</script>
