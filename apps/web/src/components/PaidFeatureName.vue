<template>
  <!-- One word in the table, and what it means on a tap: six full descriptions side by side with the plans do not fit a phone. -->
  <PopoverRoot>
    <PopoverTrigger class="state-layer flex min-h-11 w-full items-center gap-2 rounded-xl text-left">
      <!-- The narrowest phones keep the word whole instead of the icon. -->
      <component :is="icon" class="size-5 shrink-0 max-[359px]:hidden" aria-hidden="true" />
      <span class="min-w-0 break-words">{{ t(short) }}</span>
      <Info class="size-4 shrink-0 opacity-70" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent align="start" :side-offset="4" :collision-padding="16" :aria-label="t(short)" class="menu z-[60] w-72 max-w-[calc(100vw-2rem)] p-4 text-base">
        {{ t(about) }}
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<script setup lang="ts">
import { Info } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import type { Component } from "vue";
import { t } from "../lib/i18n";

defineProps<{ icon: Component; short: string; about: string }>();
</script>
