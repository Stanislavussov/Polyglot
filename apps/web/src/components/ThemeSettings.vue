<template>
  <section class="card mt-6 space-y-4" aria-labelledby="theme-title">
    <div>
      <h2 id="theme-title" class="text-xl font-semibold">{{ t("web.theme.title") }}</h2>
      <p class="mt-1 text-sm text-ink-muted">{{ t("web.theme.hint") }}</p>
    </div>
    <div role="radiogroup" aria-labelledby="theme-title" class="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <label v-for="option in OPTIONS" :key="option.value" class="choice">
        <input v-model="choice" type="radio" name="theme" class="size-5 shrink-0 accent-primary" :value="option.value" />
        <component :is="option.icon" class="size-5 shrink-0" aria-hidden="true" />
        <span class="min-w-0">{{ t(`web.theme.${option.value}`) }}</span>
      </label>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Monitor, Moon, Sun } from "lucide-vue-next";
import { ref, watch } from "vue";
import { t } from "../lib/i18n";
import { applyThemeChoice, readThemeChoice, type ThemeChoice } from "../lib/theme";

const OPTIONS: { value: ThemeChoice; icon: typeof Sun }[] = [
  { value: "system", icon: Monitor },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
];

// A device preference, not an account setting: it applies at once and stays on this device.
const choice = ref<ThemeChoice>(readThemeChoice());
watch(choice, applyThemeChoice);
</script>
