<template>
  <SettingsRow v-if="install.kind() !== 'none'" :icon="Download" :title="t('web.pwa.installTitle')" @press="install.begin" />
</template>

<script setup lang="ts">
import { Download } from "lucide-vue-next";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import SettingsRow from "./SettingsRow.vue";

const { install } = client;
</script>
