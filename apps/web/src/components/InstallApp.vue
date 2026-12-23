<template>
  <SettingsRow v-if="kind !== 'none'" :icon="Download" :title="t('web.pwa.installTitle')" @press="install" />
</template>

<script setup lang="ts">
import { Download } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { currentGuideKind, openInstallGuide, promptInstall } from "../lib/pwa-runtime";
import { toast } from "../lib/toast";
import SettingsRow from "./SettingsRow.vue";

const kind = computed(currentGuideKind);

// The browser's own install window needs this very tap; every other browser gets the walk-through.
async function install(): Promise<void> {
  if (kind.value !== "prompt") {
    openInstallGuide(false);
    return;
  }
  if (await promptInstall()) toast(t("web.pwa.installed"));
}
</script>
