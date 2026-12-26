<template>
  <!-- A new dictionary for the learner and one friend: made and offered in one step. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.shared.create") }}</template>
    <p class="mb-4 break-words text-base">{{ t("web.shared.createHint", { name: friend.nickname }) }}</p>
    <DictionaryNameForm id="shared-dictionary-form" v-model:name="name" v-model:icon="icon" @submit="create" />
    <template #footer>
      <!-- With the buttons: under the form it was below the edge of a low screen. -->
      <p v-if="error" role="alert" class="mb-3 text-sm text-danger">{{ error }}</p>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" @click="emit('close')">{{ t("web.dictionaries.cancel") }}</button>
        <button type="submit" form="shared-dictionary-form" class="btn-primary" :disabled="busy || name.trim() === ''">{{ t("web.shared.createAction") }}</button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { ApiError, api } from "../platform/api";
import { MAX_DICTIONARY_NAME, MAX_SHARED_DICTIONARIES } from "../lib/dictionary-limits";
import { t } from "../vue/i18n";
import type { Friend } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import DictionaryNameForm from "./DictionaryNameForm.vue";

const props = defineProps<{ open: boolean; friend: Friend }>();
const emit = defineEmits<{ close: []; created: [] }>();

const name = ref("");
const icon = ref<string | null>(null);
const error = ref("");
const busy = ref(false);

watch(
  () => props.open,
  () => {
    name.value = "";
    icon.value = null;
    error.value = "";
  },
);

function reason(failure: unknown): string {
  const code = failure instanceof ApiError ? failure.code : null;
  if (code === "invalid_name") return t("web.dictionaries.nameInvalid", { max: MAX_DICTIONARY_NAME });
  if (code === "too_many") return t("web.shared.tooMany", { n: MAX_SHARED_DICTIONARIES });
  if (code === "not_found") return t("web.friends.gone");
  return t("web.common.error");
}

async function create(): Promise<void> {
  if (busy.value || name.value.trim() === "") return;
  busy.value = true;
  error.value = "";
  try {
    await api.createSharedDictionary(props.friend.id, name.value, icon.value);
    emit("created");
  } catch (failure) {
    error.value = reason(failure);
  } finally {
    busy.value = false;
  }
}
</script>
