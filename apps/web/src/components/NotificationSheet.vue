<template>
  <!-- The reminders of Settings, over the page the learner is on. -->
  <BottomSheet :open="open" @close="emit('close')" @close-auto-focus="returnToFirstSteps">
    <template #title>{{ t("web.notif.title") }}</template>
    <NotificationForm />
  </BottomSheet>
</template>

<script setup lang="ts">
import { returnToFirstSteps } from "../lib/first-steps";
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";
import NotificationForm from "./NotificationForm.vue";

defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
</script>
