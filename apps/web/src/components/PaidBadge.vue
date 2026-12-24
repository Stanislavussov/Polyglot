<template>
  <!-- On a button's corner, or in a row's free end: the same gem as the Plans page in the menu. -->
  <span
    :class="[
      'pointer-events-none grid size-4 shrink-0 place-items-center rounded-full bg-primary text-primary-fg',
      corner && 'absolute -bottom-0.5 -right-0.5',
    ]"
  >
    <Gem class="size-2.5" aria-hidden="true" />
    <!-- Not on a corner: that button's own aria-label says it. -->
    <span v-if="!corner" class="sr-only">{{ t("web.explore.locked") }}</span>
  </span>
</template>

<script setup lang="ts">
import { Gem } from "lucide-vue-next";
import { t } from "../lib/i18n";

defineProps<{ corner?: boolean }>();
</script>
