<template>
  <section>
    <BackLink href="/translate/" :label="t('web.nav.translate')" />
    <h1 class="page-title">{{ t("web.disclaimer.title") }}</h1>
    <div class="card mt-6 space-y-3 text-base">
      <p>{{ t("web.disclaimer.ai") }}</p>
      <p>{{ t("web.disclaimer.scope") }}</p>
      <p>{{ t("web.disclaimer.report") }}</p>
      <button type="button" class="btn-secondary mt-3" @click="reportOpen = true">{{ t("web.report.title") }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import { reportOpen } from "../lib/report-form";
import BackLink from "./BackLink.vue";
</script>
