<template>
  <!-- The editor of the monster's own page, over the page the learner is on. -->
  <BottomSheet :open="open" panel-class="lg:max-w-4xl" @close="emit('close')" @close-auto-focus="returnToFirstSteps">
    <template #title>{{ t("web.monster.title") }}</template>
    <MonsterEditor @saved="emit('close')" />
    <!-- The editor brings its own Save bar; the cross closes. -->
    <template #footer><span /></template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { returnToFirstSteps } from "../lib/first-steps";
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";
import MonsterEditor from "./MonsterEditor.vue";

defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
</script>
