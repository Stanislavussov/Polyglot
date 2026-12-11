<template>
  <!-- The icon buttons' shape (36px, rounded-xl, the same border), so language and sound read as one row; flat, with no
       foot or shadow, because it is a label and must not look pressable. -->
  <span class="inline-flex h-9 max-w-full shrink-0 items-center gap-2 rounded-xl border border-control-line bg-surface px-2.5 align-middle text-sm font-medium text-ink">
    <LangFlag class="!size-5" :code="code" /><span class="truncate">{{ label ?? languageName(code) }}</span>
  </span>
</template>

<script setup lang="ts">
import { languageName } from "../lib/settings-store";
import LangFlag from "./LangFlag.vue";

defineProps<{ code: string; label?: string }>();
</script>
