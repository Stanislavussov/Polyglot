<template>
  <!-- A few words of the learner to themselves, behind the picture. Never shown unasked, counted or reminded of: what was
       meant to help must not turn into a reproach that keeps them away from the app. -->
  <button type="button" class="note-spot absolute inset-0 size-full" :aria-label="t('web.path.note.title')" aria-haspopup="dialog" @click="open">
    <span class="note-mark absolute bottom-2 right-2 grid size-9 place-items-center rounded-full"><component :is="note ? Quote : PenLine" class="size-4" aria-hidden="true" /></span>
  </button>
  <BottomSheet :open="shown" @close="shown = false">
    <template #title>{{ t("web.path.note.title") }}</template>
    <p v-if="note && !writing" class="whitespace-pre-line break-words text-xl font-semibold">{{ note }}</p>
    <form v-else id="path-note" @submit.prevent="keep">
      <label for="path-note-text" class="mb-3 block text-base text-ink-muted">{{ t("web.path.note.hint") }}</label>
      <textarea id="path-note-text" v-model="draft" class="field min-h-32" :maxlength="PATH_NOTE_LENGTH" />
    </form>
    <template #footer>
      <button v-if="note && !writing" type="button" class="btn-secondary max-sm:w-full" @click="write">{{ t("web.path.note.edit") }}</button>
      <!-- With nothing in it there is nothing to save, unless the words that stood there are being taken away. -->
      <button v-else type="submit" form="path-note" class="btn-primary max-sm:w-full" :disabled="!note && !draft.trim()">{{ t("web.common.save") }}</button>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { PATH_NOTE_LENGTH } from "@polyglot/core/current-skill";
import { PenLine, Quote } from "lucide-vue-next";
import { nextTick, ref } from "vue";
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";

const props = defineProps<{ note: string | null }>();
const emit = defineEmits<{ save: [note: string] }>();

const shown = ref(false);
const writing = ref(false);
// Kept while the page is: a save that failed is taken back from the plan, but not what was typed.
const draft = ref("");

function open(): void {
  writing.value = false;
  draft.value ||= props.note ?? "";
  shown.value = true;
}

async function write(): Promise<void> {
  writing.value = true;
  await nextTick();
  document.getElementById("path-note-text")?.focus();
}

/** Shown as kept at once: the plan sends it after the page has it. */
function keep(): void {
  emit("save", draft.value.trim());
  shown.value = false;
}

defineExpose({ open });
</script>

<style scoped>
.note-spot {
  border-radius: inherit;
}
/* Inside the picture, which cuts off what stands out of it. */
.note-spot:focus-visible {
  outline-offset: -4px;
}
.note-mark {
  background: color-mix(in srgb, var(--color-monster-graphite) 70%, transparent);
  color: var(--color-primary-fg);
}
.note-spot:hover .note-mark {
  background: var(--color-monster-graphite);
}
</style>
