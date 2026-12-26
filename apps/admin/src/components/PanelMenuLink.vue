<template>
  <a
    :href="page.href"
    :aria-current="page.href === current ? 'page' : undefined"
    class="flex min-h-11 scroll-my-4 items-center gap-2.5 rounded-md px-3 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:min-h-7 lg:[@media(pointer:coarse)]:min-h-11"
    :class="
      page.href === current
        ? 'bg-indigo-50 font-medium text-indigo-700'
        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
    "
  >
    <component :is="page.icon" class="size-4 shrink-0" :class="page.href !== current && 'text-gray-500'" aria-hidden="true" />
    {{ page.name }}
  </a>
</template>

<script setup lang="ts">
import type { PanelPage } from "../lib/navigation";

defineProps<{ page: PanelPage; current: string | null }>();
</script>
