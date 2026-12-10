<template>
  <button type="button" class="btn-secondary" :aria-pressed="pressed" :class="pressed ? '!bg-primary-soft !text-primary-soft-fg' : ''">
    <Check v-if="pressed" class="size-4" aria-hidden="true" /><slot />
  </button>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";

// The tick, not only the tint, says "on": state is never shown by colour alone.
defineProps<{ pressed: boolean }>();
</script>
