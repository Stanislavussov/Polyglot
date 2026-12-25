<template>
  <button type="button" class="filter-chip" :aria-pressed="pressed">
    <Check v-if="pressed" class="size-4 shrink-0" aria-hidden="true" /><slot />
  </button>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";

// The tick, not only the tint, says "on": state is never shown by colour alone.
defineProps<{ pressed: boolean }>();
</script>
