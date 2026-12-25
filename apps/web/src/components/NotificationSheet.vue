<template>
  <!-- The reminders, over the page the learner is on. Each change is saved as it is made, so Done only closes. -->
  <BottomSheet :open="open" @close="emit('close')" @close-auto-focus="(event) => emit('closeAutoFocus', event)">
    <template #title>{{ t("web.notif.title") }}</template>
    <NotificationForm />
    <template #footer>
      <button type="button" class="btn-primary w-full py-3 sm:w-auto sm:py-2" @click="emit('close')">{{ t("web.common.done") }}</button>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";
import NotificationForm from "./NotificationForm.vue";

defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: []; closeAutoFocus: [event: Event] }>();
</script>
