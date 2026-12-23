<template>
  <!-- One look for every language on a card: the flag and the name, no frame, as tall as the 36px buttons beside it. -->
  <span
    :class="['inline-flex h-9 max-w-full items-center gap-2 align-middle text-sm font-medium text-ink', yielding ? 'min-w-5' : 'shrink-0']"
    :title="yielding ? (label ?? languageName(code)) : undefined"
  >
    <LangFlag class="!size-5 shrink-0" :code="code" /><span :class="['truncate', yielding && 'max-[374px]:sr-only']">{{ label ?? languageName(code) }}</span>
  </span>
</template>

<script setup lang="ts">
import { languageName } from "../lib/settings-store";
import LangFlag from "./LangFlag.vue";

// `yielding`: in a row with a named button the language gives way first — it shortens, and under 375px only the flag
// is left (the name stays for screen readers), because the button's word must never be cut.
defineProps<{ code: string; label?: string; yielding?: boolean }>();
</script>
