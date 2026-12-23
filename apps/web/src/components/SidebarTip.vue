<template>
  <TooltipProvider :delay-duration="150">
    <TooltipRoot :disabled="!collapsed">
      <TooltipTrigger as-child><slot /></TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          side="right"
          :side-offset="10"
          class="z-50 whitespace-nowrap rounded bg-ink px-2 py-1 text-sm font-medium text-surface"
        >
          {{ text }}
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>

<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from "reka-ui";

// Labels are visible when the menu is open, so the tooltip only speaks for a folded, icons-only menu.
defineProps<{ text: string; collapsed: boolean }>();
</script>
