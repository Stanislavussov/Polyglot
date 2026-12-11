<template>
  <DropdownMenuRoot v-if="items.length > 0">
    <DropdownMenuTrigger :class="EXPLORE_BTN" :title="menuLabel" :aria-label="menuLabel">
      <Sparkles class="size-4" aria-hidden="true" /><span v-if="labelled" class="hidden sm:inline">{{ menuLabel }}</span>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <!-- The panel moves focus to what the action opened; handing it back to the trigger scrolled the page away. -->
      <DropdownMenuContent align="end" :side-offset="8" :collision-padding="16" :class="MENU" @close-auto-focus.prevent>
        <ActionMenuItem v-for="action in items" :key="action.key" :action="action" />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script setup lang="ts">
import { Sparkles } from "lucide-vue-next";
import { DropdownMenuContent, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { computed } from "vue";
import { type BarAction, MENU } from "../lib/action-bar";
import type { WordExplore } from "../lib/use-word-explore";
import ActionMenuItem from "./ActionMenuItem.vue";

const EXPLORE_BTN = "btn-secondary !min-h-11 min-w-11 gap-1.5 !px-2 !text-sm sm:!min-h-9 sm:min-w-9";

/** `lead`: the place's own actions, listed first (the translate card's other meanings). `labelled`: the name beside the icon from sm up. */
const props = withDefaults(defineProps<{ explore: WordExplore; lead?: BarAction[]; labelled?: boolean }>(), {
  lead: () => [],
  labelled: true,
});

const { actions, menuLabel } = props.explore;
const items = computed(() => [...props.lead, ...actions.value]);
</script>
