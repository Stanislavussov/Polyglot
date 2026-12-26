<template>
  <!-- A dictionary's name and icon; the buttons live in the sheet's footer and submit it by `id`. -->
  <form class="space-y-2" @submit.prevent="emit('submit')">
    <label class="block text-sm font-medium" for="dictionary-name">{{ t("web.dictionaries.namePlaceholder") }}</label>
    <div class="flex items-center gap-3">
      <!-- Like Notion: the icon is a square button before the name that opens the emoji grid. -->
      <PopoverRoot v-model:open="pickerOpen">
        <PopoverTrigger
          ref="iconButton"
          type="button"
          class="grid size-12 shrink-0 place-items-center state-layer rounded-2xl bg-surface-muted text-2xl"
          :aria-label="t('web.dictionaries.icon')"
          :title="t('web.dictionaries.icon')"
        >
          <span v-if="icon">{{ icon }}</span>
          <SmilePlus v-else class="size-5 text-ink-muted" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverPortal>
          <PopoverContent v-bind="spot" align="start" @open-auto-focus="focusWithoutKeyboard" class="z-[60] menu p-3">
            <EmojiPicker study :model-value="icon" @update:model-value="pickIcon" />
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
      <input
        id="dictionary-name"
        ref="nameInput"
        v-model="name"
        class="field min-h-12 min-w-0 flex-1"
        :maxlength="MAX_DICTIONARY_NAME"
        :placeholder="t('web.dictionaries.namePlaceholder')"
      />
    </div>
    <p class="text-right text-sm text-ink-muted">{{ name.length }}/{{ MAX_DICTIONARY_NAME }}</p>
  </form>
</template>

<script setup lang="ts">
import { SmilePlus } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { onMounted, ref } from "vue";
import { MAX_DICTIONARY_NAME } from "../lib/dictionary-limits";
import { EMOJI_POPOVER_HEIGHT } from "../lib/emoji-set";
import { t } from "../vue/i18n";
import { visibleSpot } from "../lib/visible-spot";
import EmojiPicker from "./EmojiPicker.vue";

const name = defineModel<string>("name", { required: true });
const icon = defineModel<string | null>("icon", { required: true });
const emit = defineEmits<{ submit: [] }>();

const nameInput = ref<HTMLInputElement | null>(null);
const pickerOpen = ref(false);
const iconButton = ref<InstanceType<typeof PopoverTrigger> | null>(null);
const spot = visibleSpot(() => iconButton.value?.$el, EMOJI_POPOVER_HEIGHT);

// By finger the picker opens for a look: its search field, focused, would bring the keyboard up over half of it.
function focusWithoutKeyboard(event: Event): void {
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  event.preventDefault();
  // The event comes from the wrapper that positions the popover; the popover itself takes the focus.
  (event.target as HTMLElement).querySelector<HTMLElement>("[role=dialog]")?.focus({ preventScroll: true });
}

function pickIcon(next: string | null): void {
  icon.value = next;
  pickerOpen.value = false;
}

// The dialog takes the focus first, as it opens.
onMounted(() => setTimeout(() => nameInput.value?.focus(), 50));
</script>
