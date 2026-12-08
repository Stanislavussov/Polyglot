<template>
  <!-- The tick rides on the flag: beside the name it cut "Українська" short on a 390px phone. -->
  <span class="relative inline-flex shrink-0">
    <LangFlag :code="code" />
    <span v-if="selected" class="absolute -bottom-1 -right-1.5 grid size-4 place-items-center rounded-full bg-primary text-primary-fg ring-2 ring-surface">
      <Check class="size-3" :stroke-width="3" aria-hidden="true" />
    </span>
  </span>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";
import LangFlag from "./LangFlag.vue";

defineProps<{ code: string; selected: boolean }>();
</script>
