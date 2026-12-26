<template>
  <!-- Where a line of the Ascent stands: a green tick once it is done (owner, 2026-12-26: passed is green, under way is yellow), before that a grey picture of what it is about, in gold on
       the one to do now. Never a ring or a filled circle: they read as something to press (owner, 2026-12-26). The words beside
       it say "done" to a screen reader. As tall as the first line; in a list with the class `trail` a path joins the marks. -->
  <span class="grid h-6 w-5 shrink-0 place-items-center" aria-hidden="true">
    <Check v-if="done" class="size-5 text-hue-green" />
    <component :is="icon" v-else :class="['size-5', now ? 'text-hue-yellow' : 'text-ink-muted']" />
  </span>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";
import type { Component } from "vue";

defineProps<{ icon: Component; done?: boolean; now?: boolean }>();
</script>
