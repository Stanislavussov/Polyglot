<template>
  <!-- The one "back" link above a sub-page's title; -my-2 keeps its 44px tap height from widening the gap to the title. -->
  <a :href="href" class="-my-2 flex min-h-11 w-fit items-center gap-1 text-sm text-ink-muted hover:underline">
    <ChevronLeft class="size-4" aria-hidden="true" />{{ label }}
  </a>
</template>

<script setup lang="ts">
import { ChevronLeft } from "lucide-vue-next";

defineProps<{ href: string; label: string }>();
</script>
