<template>
  <!-- Removed: the save button comes back, and pressing it is the undo — no extra pill to reflow the header. -->
  <button
    v-if="state !== 'saved'"
    type="button"
    :class="SAVE_BTN"
    :disabled="pending"
    :title="t(state === 'removed' ? 'web.translate.undo' : 'web.translate.save')"
    :aria-label="t(state === 'removed' ? 'web.translate.undo' : 'web.translate.save')"
    @click="state === 'removed' ? emit('restore') : emit('save')"
  >
    <BookmarkPlus class="size-4" stroke-width="2.5" aria-hidden="true" /><span class="hidden sm:inline">{{ t("web.translate.save") }}</span>
  </button>
  <!-- Saved: the button turns into the opposite action, in red, so the two states never look alike. -->
  <button
    v-else
    type="button"
    :class="SAVED_BTN"
    :disabled="pending"
    :title="t('web.translate.removeFromDictionary')"
    :aria-label="t('web.translate.removeFromDictionary')"
    @click="emit('remove')"
  >
    <Trash2 class="size-4" aria-hidden="true" /><span class="hidden sm:inline">{{ t("web.translate.removeFromDictionary") }}</span>
  </button>
</template>

<script setup lang="ts">
import { BookmarkPlus, Trash2 } from "lucide-vue-next";
import { t } from "../../lib/i18n";
import { SAVE_BTN, SAVED_BTN, type SaveState } from "../../lib/save-button";

defineProps<{ state: SaveState; pending?: boolean }>();
const emit = defineEmits<{ save: []; remove: []; restore: [] }>();
</script>
