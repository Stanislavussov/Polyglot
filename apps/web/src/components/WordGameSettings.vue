<template>
  <section class="card mt-6 space-y-4" aria-labelledby="games-title">
    <h2 id="games-title" class="text-xl font-semibold">{{ t("web.games.title") }}</h2>
    <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span class="min-w-0">
        <span class="block text-base">{{ t("web.games.showTranslation") }}</span>
        <span class="mt-1 block text-sm text-ink-muted">{{ t("web.games.showTranslationHint") }}</span>
      </span>
      <input v-model="showGameTranslation" type="checkbox" role="switch" class="switch" />
    </label>
  </section>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import { showGameTranslation } from "../lib/word-game-settings";
</script>
