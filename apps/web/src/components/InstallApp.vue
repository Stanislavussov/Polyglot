<template>
  <SettingsRow v-if="kind !== 'none'" :icon="Download" :title="t('web.pwa.installTitle')" @press="installApp" />
</template>

<script setup lang="ts">
import { Download } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../vue/i18n";
import { installApp } from "../lib/install-app";
import { currentGuideKind } from "../vue/pwa-runtime";
import SettingsRow from "./SettingsRow.vue";

const kind = computed(currentGuideKind);
</script>
