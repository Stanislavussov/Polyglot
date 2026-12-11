<template>
  <!-- One button for what the box does; the jobs sit in its menu, so a new one joins the list instead of crowding
       the tool row, which two side-by-side buttons already overflowed on a phone. -->
  <DropdownMenuRoot>
    <DropdownMenuTrigger
      class="inline-flex h-11 shrink-0 items-center gap-1 rounded-full border border-b-[5px] border-line bg-surface-muted bg-button-sheen shadow-edge pl-3 pr-2 text-ink transition-colors hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60"
      :aria-label="`${t('web.composer.mode')}: ${t(active.label)}`"
      :title="t(active.label)"
      :disabled="disabled"
      @mousedown.prevent
    >
      <component :is="active.icon" class="size-5" aria-hidden="true" />
      <ChevronDown class="size-4 text-ink-muted" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent align="start" :side-offset="8" :collision-padding="16" :class="MENU" @close-auto-focus.prevent="emit('chosen')">
        <DropdownMenuRadioGroup :model-value="modelValue" @update:model-value="pick">
          <DropdownMenuRadioItem v-for="option in COMPOSER_MODES" :key="option.mode" :value="option.mode" :class="MENU_ITEM">
            <component :is="option.icon" class="size-5" aria-hidden="true" />{{ t(option.label) }}
            <DropdownMenuItemIndicator class="ml-auto"><Check class="size-4 text-primary" aria-hidden="true" /></DropdownMenuItemIndicator>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script setup lang="ts">
import { Check, ChevronDown } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuItemIndicator,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed } from "vue";
import { MENU, MENU_ITEM } from "../lib/action-bar";
import { COMPOSER_MODES, type ComposerMode, composerMode } from "../lib/composer-modes";
import { t } from "../lib/i18n";

const props = defineProps<{ modelValue: ComposerMode; disabled?: boolean }>();
// `chosen` fires once the menu has closed, so the page can hand focus back to its text box.
const emit = defineEmits<{ "update:modelValue": [mode: ComposerMode]; chosen: [] }>();

const active = computed(() => composerMode(props.modelValue));

function pick(value: unknown): void {
  const option = COMPOSER_MODES.find((candidate) => candidate.mode === value);
  if (option) emit("update:modelValue", option.mode);
}
</script>
