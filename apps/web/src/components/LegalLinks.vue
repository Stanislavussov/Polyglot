<template>
  <nav class="flex flex-wrap items-center gap-x-5" :aria-label="t('web.legal.terms')">
    <a
      v-for="link in LINKS"
      :key="link.href"
      :href="link.href"
      target="_blank"
      rel="noopener"
      class="inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
    >
      {{ t(link.label) }}
    </a>
  </nav>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import { PRIVACY_URL, TERMS_URL } from "../lib/legal";

const LINKS = [
  { href: TERMS_URL, label: "web.legal.terms" },
  { href: PRIVACY_URL, label: "web.legal.privacy" },
] as const;
</script>
