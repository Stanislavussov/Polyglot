<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.learn.back')" />
    <h1 class="page-title">{{ t("web.learn.grammar") }}</h1>
    <GrammarCheck id="grammar-text" />
  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { t } from "../lib/i18n";
import GrammarCheck from "./GrammarCheck.vue";
</script>
