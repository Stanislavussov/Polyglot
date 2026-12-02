<template>
  <section class="space-y-4">
    <a href="/learn/" class="-my-2 inline-flex min-h-11 items-center text-sm text-ink-muted hover:underline">{{ t("web.learn.back") }}</a>
    <h1 class="text-2xl font-bold tracking-tight">{{ t("web.learn.grammar") }}</h1>
    <p class="text-sm text-ink-muted">{{ t("web.learn.grammar.intro") }}</p>
    <GrammarCheck id="grammar-text" />
  </section>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import GrammarCheck from "./GrammarCheck.vue";
</script>
