<template>
  <!-- One look for every language on a card: the flag and the name, no frame, as tall as the 36px buttons beside it. -->
  <span class="inline-flex h-9 max-w-full shrink-0 items-center gap-2 align-middle text-sm font-medium text-ink">
    <LangFlag class="!size-5" :code="code" /><span class="truncate">{{ label ?? languageName(code) }}</span>
  </span>
</template>

<script setup lang="ts">
import { languageName } from "../lib/settings-store";
import LangFlag from "./LangFlag.vue";

defineProps<{ code: string; label?: string }>();
</script>
