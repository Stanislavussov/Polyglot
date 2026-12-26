<template>
  <span class="block min-w-0 space-y-1">
    <span :lang="lang" class="block break-words text-base font-medium">{{ sayClue(clue, lang) }}</span>
    <span v-if="translated" :lang="into" class="block break-words text-sm text-ink-muted">{{ sayClue(clue, into) }}</span>
  </span>
</template>

<script setup lang="ts">
import type { LockLang } from "@polyglot/core/lock-books";
import { sayClue } from "../lib/code-lock/books";
import type { LockClue } from "../lib/code-lock/puzzle";

// The same clue said in the learner's own language is its translation.
defineProps<{ clue: LockClue; lang: LockLang; into: LockLang; translated: boolean }>();
</script>
