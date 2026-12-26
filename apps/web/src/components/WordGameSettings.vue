<template>
  <SettingsRow :icon="Gamepad2" :title="t('web.games.title')">
    <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span class="min-w-0">
        <span class="block text-base">{{ t("web.games.showTranslation") }}</span>
        <span class="mt-1 block text-sm text-ink-muted">{{ t("web.games.showTranslationHint") }}</span>
      </span>
      <input v-model="showGameTranslation" type="checkbox" role="switch" class="switch" />
    </label>
  </SettingsRow>
</template>

<script setup lang="ts">
import { Gamepad2 } from "lucide-vue-next";
import { t } from "../vue/i18n";
import { showGameTranslation } from "../lib/word-game-settings";
import SettingsRow from "./SettingsRow.vue";
</script>
