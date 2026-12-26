<template>
  <!-- One button for what the box does; the jobs sit in its menu, so a new one joins the list instead of crowding
       the tool row, which two side-by-side buttons already overflowed on a phone. -->
  <DropdownMenuRoot>
    <DropdownMenuTrigger
      class="btn-secondary h-11 shrink-0 !gap-1 !pl-3 !pr-2"
      :aria-label="`${t('web.composer.mode')}: ${t(active.label)}`"
      :title="t(active.label)"
      :disabled="disabled"
      @mousedown.prevent
    >
      <component :is="active.icon" class="size-5" aria-hidden="true" />
      <ChevronDown class="size-4" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent align="start" :side-offset="8" :collision-padding="16" :class="MENU" @close-auto-focus.prevent="onClosed">
        <DropdownMenuRadioGroup :model-value="modelValue" @update:model-value="pick">
          <DropdownMenuRadioItem v-for="option in offered" :key="option.mode" :value="option.mode" :class="MENU_ITEM">
            <component :is="option.icon" class="size-5" aria-hidden="true" />{{ t(option.label) }}
            <PaidBadge v-if="lockedMode(option)" class="ml-auto" />
            <DropdownMenuItemIndicator v-else class="ml-auto"><Check class="size-4 text-primary" aria-hidden="true" /></DropdownMenuItemIndicator>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script setup lang="ts">
import { type PlanRowId } from "../lib/plan-rows";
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
import { MENU, MENU_ITEM } from "../vue/action-bar";
import { COMPOSER_MODES, type ComposerMode, composerMode } from "../vue/composer-modes";
import { t } from "../vue/i18n";
import { featureAccess, needsPlan, showPlansFor } from "../vue/paid-features";
import PaidBadge from "./PaidBadge.vue";

const props = defineProps<{ modelValue: ComposerMode; disabled?: boolean }>();
// `chosen` fires once the menu has closed, so the page can hand focus back to its text box.
const emit = defineEmits<{ "update:modelValue": [mode: ComposerMode]; chosen: [] }>();

const active = computed(() => composerMode(props.modelValue));

const offered = computed(() => COMPOSER_MODES.filter((option) => !("feature" in option) || featureAccess(option.feature) !== "off"));

let refused: PlanRowId | null = null;

const lockedMode = (option: (typeof COMPOSER_MODES)[number]) => needsPlan("feature" in option ? option.feature : undefined);

function pick(value: unknown): void {
  const option = COMPOSER_MODES.find((candidate) => candidate.mode === value);
  if (!option) return;
  refused = lockedMode(option);
  if (refused) showPlansFor(refused);
  else emit("update:modelValue", option.mode);
}

// The plans are opening: the text box must not take the focus from them.
function onClosed(): void {
  if (!refused) emit("chosen");
  refused = null;
}
</script>
