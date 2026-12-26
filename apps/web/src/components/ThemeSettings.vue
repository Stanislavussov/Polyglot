<template>
  <SettingsRow :icon="Palette" :title="t('web.theme.title')" :value="t(`web.theme.${choice}`)">
    <p id="theme-hint" class="mb-4 text-sm text-ink-muted">{{ t("web.theme.hint") }}</p>
    <div role="radiogroup" :aria-label="t('web.theme.title')" aria-describedby="theme-hint" class="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <label v-for="option in OPTIONS" :key="option.value" class="choice">
        <input v-model="choice" type="radio" name="theme" class="size-5 shrink-0" :value="option.value" />
        <component :is="option.icon" class="size-5 shrink-0" aria-hidden="true" />
        <span class="min-w-0">{{ t(`web.theme.${option.value}`) }}</span>
      </label>
    </div>
  </SettingsRow>
</template>

<script setup lang="ts">
import { Monitor, Moon, Palette, Sun } from "lucide-vue-next";
import { ref, watch } from "vue";
import { t } from "../vue/i18n";
import { applyThemeChoice, readThemeChoice, type ThemeChoice } from "../lib/theme";
import SettingsRow from "./SettingsRow.vue";

const OPTIONS: { value: ThemeChoice; icon: typeof Sun }[] = [
  { value: "system", icon: Monitor },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
];

// A device preference, not an account setting: it applies at once and stays on this device.
const choice = ref<ThemeChoice>(readThemeChoice());
watch(choice, applyThemeChoice);
</script>
