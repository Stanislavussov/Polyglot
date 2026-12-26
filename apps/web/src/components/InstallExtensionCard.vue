<template>
  <div class="card mt-6 space-y-4">
    <MonsterPlug :connected="false" />
    <p class="text-base">{{ t("web.extension.connectText") }}</p>
    <p class="text-base">{{ t("web.extension.doneText") }}</p>
    <a :href="storeUrl" target="_blank" rel="noopener" class="btn-primary">{{ t("web.extension.installButton") }}</a>
    <p class="text-sm text-ink-muted">{{ t("web.extension.installHint") }}</p>
  </div>
  <ExtensionConnections />
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";
import ExtensionConnections from "./ExtensionConnections.vue";
import MonsterPlug from "./MonsterPlug.vue";

defineProps<{ storeUrl: string }>();
</script>
