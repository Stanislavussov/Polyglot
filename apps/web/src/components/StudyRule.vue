<template>
  <div class="space-y-6">
    <p v-if="rule.inEnglish" class="text-sm text-ink-muted">{{ t("web.rules.inEnglish") }}</p>
    <p class="text-xl" :lang="textLang">{{ rule.rule }}</p>

    <!-- Wide for a phone: it scrolls inside its own box, and the keyboard can scroll it too. -->
    <div v-if="rule.forms.length" class="overflow-x-auto rounded-2xl bg-surface-muted p-4" tabindex="0" role="group" :aria-label="rule.form">
      <table class="w-full text-left text-base [overflow-wrap:normal]">
        <tbody>
          <tr v-for="(row, index) in rule.forms" :key="index" class="align-top">
            <template v-for="(cell, column) in row" :key="column">
              <th v-if="column === 0" scope="row" class="py-2 pr-4 font-normal text-ink-muted" :lang="textLang">{{ cell }}</th>
              <td v-else class="py-2 pr-4 font-medium last:pr-0" :lang="lang">{{ cell }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>

    <section v-if="rule.examples.length" class="space-y-3">
      <h3 class="text-xl font-semibold">{{ t("web.rules.examples") }}</h3>
      <ul class="space-y-3">
        <li v-for="example in rule.examples" :key="example.text">
          <p class="text-xl" :lang="lang" v-bind="READABLE">{{ example.text }}</p>
          <p class="text-base text-ink-muted" :lang="textLang">{{ example.meaning }}</p>
        </li>
      </ul>
    </section>

    <section v-if="rule.native" class="space-y-2">
      <h3 class="text-xl font-semibold">{{ t("web.rules.native") }}</h3>
      <p class="text-base" :lang="textLang">{{ rule.native }}</p>
    </section>
    <slot />
    <CardFold v-if="rule.sources.length" plain :label="t('web.rules.sources')">
      <ul>
        <li v-for="source in rule.sources" :key="source.url + source.section">
          <a :href="source.url" target="_blank" rel="noopener" class="inline-flex min-h-11 items-center text-base text-primary underline [overflow-wrap:anywhere]" :lang="lang">{{ source.section }}</a>
        </li>
      </ul>
    </CardFold>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { lang as uiLang, t } from "../lib/i18n";
import type { RuleText } from "../lib/rules-api";
import { READABLE } from "../lib/word-help";
import CardFold from "./CardFold.vue";

const props = defineProps<{ rule: RuleText; lang: string }>();
const textLang = computed(() => (props.rule.inEnglish ? "en" : uiLang.value));
</script>
