<template>
  <!-- In sight before every game, not behind a menu: one language or all mixed is the first thing to decide here. -->
  <div v-if="studied.length > 1" role="group" :aria-label="t('web.games.language')">
    <p class="text-sm text-ink-muted" aria-hidden="true">{{ t("web.games.language") }}</p>
    <div class="mt-2 flex flex-wrap gap-2">
      <ToggleChip v-for="code in studied" :key="code" :pressed="modelValue === code" @click="emit('update:modelValue', code)">
        <LangFlag :code="code" />{{ languageName(code) }}
      </ToggleChip>
      <ToggleChip :pressed="modelValue === ALL_LANGUAGES" @click="emit('update:modelValue', ALL_LANGUAGES)">{{ t("web.feed.allLangs") }}</ToggleChip>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { languageName, settings } from "../lib/settings-store";
import LangFlag from "./LangFlag.vue";
import ToggleChip from "./ToggleChip.vue";

/** A studied language, or `ALL_LANGUAGES` for every one of them in one game. */
defineProps<{ modelValue: string }>();
const emit = defineEmits<{ "update:modelValue": [language: string] }>();

const studied = computed(() => settings.value?.learningLangs ?? []);
</script>
