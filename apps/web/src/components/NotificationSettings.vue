<template>
  <SettingsRow v-if="notif" :icon="Bell" :title="t('web.notif.title')" :value="notif.enabled ? [...notif.times].sort().join(', ') : undefined">
    <NotificationForm />
  </SettingsRow>
</template>

<script setup lang="ts">
import { Bell } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { settings } from "../lib/settings-store";
import NotificationForm from "./NotificationForm.vue";
import SettingsRow from "./SettingsRow.vue";

const notif = computed(() => settings.value?.notifications ?? null);
</script>
