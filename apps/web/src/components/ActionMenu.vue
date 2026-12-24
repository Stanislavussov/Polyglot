<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger :class="small ? 'btn-icon' : 'btn-secondary shrink-0 !px-3'" :aria-label="t('web.dictionary.more')" :title="t('web.dictionary.more')">
      <Ellipsis :class="small ? 'size-4' : 'size-5'" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent align="end" :side-offset="6" :collision-padding="16" :class="MENU">
        <ActionMenuItem v-for="action in actions" :key="action.key" :action="action" />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script setup lang="ts">
import { Ellipsis } from "lucide-vue-next";
import { DropdownMenuContent, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { type BarAction, MENU } from "../lib/action-bar";
import { t } from "../lib/i18n";
import ActionMenuItem from "./ActionMenuItem.vue";

/** `small`: the size of a word card's icon buttons, for a place in their row. */
defineProps<{ actions: BarAction[]; small?: boolean }>();
</script>
