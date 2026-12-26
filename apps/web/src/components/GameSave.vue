<template>
  <SaveButton v-if="offered" :saved="state === 'saved'" :aria-label="`${t(state === 'saved' ? 'web.translate.saved' : 'web.translate.save')}: ${word}`" @click="state !== 'saved' && emit('save')" />
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { t } from "../vue/i18n";
import type { SaveState } from "../lib/save-button";
import SaveButton from "./word/SaveButton.vue";

/** Save on the row of a word met in a game; nothing for a word that came from the dictionary. */
const props = defineProps<{ word: string; state: SaveState }>();
const emit = defineEmits<{ save: [] }>();

// Once shown it stays and says "Saved": the pressed button must not vanish from under the finger and the focus.
const offered = ref(props.state !== "saved");
watch(
  () => props.state,
  (state) => {
    if (state !== "saved") offered.value = true;
  },
);
</script>
