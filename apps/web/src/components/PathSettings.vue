<template>
  <!-- One row on the plan. What is set opens in sheets over it, so the page under them never grows. -->
  <div>
    <SettingsRow id="plan-settings" :icon="SlidersHorizontal" :title="t('web.path.settings')">
      <SettingsRow id="plan-pace" :icon="Flag" :title="paceTitle" @press="paceOpen = true" />
      <SettingsRow id="plan-topics" done :icon="Tags" :title="t('web.path.topics.mine')"><TopicPicker /></SettingsRow>
      <SettingsRow v-if="reminders" id="plan-reminders" done :icon="Bell" :title="t('web.path.reminders')"><NotificationForm study /></SettingsRow>
    </SettingsRow>
    <!-- Not inside its row: the steps of the plan open it as well, without the list. -->
    <BottomSheet done :open="paceOpen" @close="paceOpen = false">
      <template #title>{{ paceTitle }}</template>
      <PathLevel :level="level" :tested="tested" :opens-at="opensAt" @choose="(from) => emit('save', { lang, level: from })" @test="emit('test')" />
      <PathPace class="mt-6" :lang="lang" :plan="plan" @save="emit('save', $event)" @reload="emit('reload')" />
      <button type="button" class="btn-secondary mt-5 max-w-full whitespace-normal text-center" @click="emit('leave')">{{ t("web.path.other") }}</button>
    </BottomSheet>
  </div>
</template>

<script setup lang="ts">
import { Bell, Flag, SlidersHorizontal, Tags } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { reminders } from "../lib/settings-store";
import type { PathLanguage, PathPatch, PathPlan } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import NotificationForm from "./NotificationForm.vue";
import PathLevel from "./PathLevel.vue";
import PathPace from "./PathPace.vue";
import SettingsRow from "./SettingsRow.vue";
import TopicPicker from "./TopicPicker.vue";

const props = defineProps<{ lang: string; level: NonNullable<PathLanguage["level"]>; tested: boolean; plan: PathPlan; opensAt: string | null }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: []; test: []; leave: [] }>();
/** The sheet with the level, the goal and the pace. */
const paceOpen = defineModel<boolean>("paceOpen", { default: false });
const paceTitle = computed(() => t(props.plan.short ? "web.path.changeShort" : "web.path.change"));
</script>
