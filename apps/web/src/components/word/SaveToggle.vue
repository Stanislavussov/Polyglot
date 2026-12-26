<template>
  <!-- Removed: the save button comes back, and pressing it is the undo — no extra pill to reflow the header. -->
  <SaveButton v-if="state !== 'saved'" :disabled="pending" @click="state === 'removed' ? emit('restore') : emit('save')" />
  <!-- Saved: the button turns into the opposite action, in red, so the two states never look alike (two teal tints did). -->
  <button
    v-else
    type="button"
    class="btn-icon-danger"
    :disabled="pending"
    :title="t('web.translate.removeFromDictionary')"
    :aria-label="t('web.translate.removeFromDictionary')"
    @click="emit('remove')"
  >
    <Trash2 class="size-4" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { Trash2 } from "lucide-vue-next";
import { t } from "../../vue/i18n";
import type { SaveState } from "../../lib/save-button";
import SaveButton from "./SaveButton.vue";

defineProps<{ state: SaveState; pending?: boolean }>();
const emit = defineEmits<{ save: []; remove: []; restore: [] }>();
</script>
