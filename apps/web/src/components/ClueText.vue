<template>
  <span class="block min-w-0 space-y-1">
    <span :lang="lang" class="block break-words text-base font-medium">{{ say(clue, lang) }}</span>
    <span v-if="translated" :lang="into" class="block break-words text-sm text-ink-muted">{{ say(clue, into) }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { Clue } from "../lib/code-lock/clues";
import type { LockLang } from "../lib/code-lock/numbers";
import { isLockLang, say } from "../lib/code-lock/sayings";
import { lang as siteLang } from "../lib/i18n";
import { settings } from "../lib/settings-store";

defineProps<{ clue: Clue; lang: LockLang; translated: boolean }>();

// The same clue said in the learner's own language is its translation; the site's language stands in for one not spoken here.
const into = computed<LockLang>(
  () => [settings.value?.nativeLang ?? "", siteLang.value].find(isLockLang) ?? "en",
);
</script>
