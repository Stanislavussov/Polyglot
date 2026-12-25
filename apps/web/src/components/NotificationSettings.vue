<template>
  <div v-if="reminders">
    <SettingsRow :icon="Bell" :title="t('web.notif.title')" :value="reminders.enabled ? [...reminders.times].sort().join(', ') : undefined" @press="open = true" />
    <NotificationSheet :open="open" @close="open = false" />
  </div>
</template>

<script setup lang="ts">
import { Bell } from "lucide-vue-next";
import { ref } from "vue";
import { t } from "../lib/i18n";
import { reminders } from "../lib/settings-store";
import NotificationSheet from "./NotificationSheet.vue";
import SettingsRow from "./SettingsRow.vue";

const open = ref(false);
</script>
