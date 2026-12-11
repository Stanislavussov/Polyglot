<template>
  <DropdownMenuRoot v-if="items.length > 0">
    <!-- The card's one icon-button shape, the same as Save, the speaker and the settings beside it. -->
    <DropdownMenuTrigger class="btn-icon" :title="menuLabel" :aria-label="menuLabel">
      <Sparkles class="size-4" aria-hidden="true" />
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

/** `lead`: the place's own actions, listed first (the translate card's other meanings). */
const props = withDefaults(defineProps<{ explore: WordExplore; lead?: BarAction[] }>(), { lead: () => [] });

const { actions, menuLabel } = props.explore;
const items = computed(() => [...props.lead, ...actions.value]);
</script>
