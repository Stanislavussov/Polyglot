<template>
  <section>
    <BackLink href="/translate/" :label="t('web.nav.translate')" />
    <h1 class="page-title">{{ t("web.disclaimer.title") }}</h1>
    <div class="card mt-6">
      <!-- The card is as wide as on every page; only the lines stop where they are still easy to read. -->
      <div class="max-w-prose space-y-8 text-base">
        <p>{{ t("web.disclaimer.lead") }}</p>
        <div v-for="part in ABOUT" :key="part">
          <h2 class="text-xl font-semibold">{{ t(`web.disclaimer.${part}.title`) }}</h2>
          <p class="mt-2">{{ t(`web.disclaimer.${part}.text`) }}</p>
        </div>
        <div>
          <h2 class="text-xl font-semibold">{{ t("web.disclaimer.rules.title") }}</h2>
          <ul class="mt-2 list-disc space-y-2 pl-5 marker:text-ink-muted">
            <li v-for="rule in RULES" :key="rule">{{ t(`web.disclaimer.rules.${rule}`) }}</li>
          </ul>
        </div>
        <div>
          <h2 class="text-xl font-semibold">{{ t("web.disclaimer.beta.title") }}</h2>
          <p class="mt-2">{{ t("web.disclaimer.beta.text") }}</p>
        </div>
        <div>
          <h2 class="text-xl font-semibold">{{ t("web.disclaimer.report.title") }}</h2>
          <p class="mt-2">{{ t("web.disclaimer.report.text") }}</p>
          <button type="button" class="btn-secondary mt-4" @click="reportOpen = true">{{ t("web.report.title") }}</button>
        </div>
        <a :href="PRIVACY_URL" target="_blank" rel="noopener" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{{ t("web.disclaimer.privacy") }}</a>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import { reportOpen } from "../lib/report-form";
import BackLink from "./BackLink.vue";

const ABOUT = ["what", "errors", "check", "level"] as const;
const RULES = ["private", "record", "respect", "law", "limits", "authors"] as const;
const PRIVACY_URL = "https://polyglot.monster/privacy/";
</script>
