<template>
  <!-- A new dictionary for the learner and one friend: made and offered in one step. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.shared.create") }}</template>
    <p class="mb-4 break-words text-base">{{ t("web.shared.createHint", { name: friend.nickname }) }}</p>
    <DictionaryNameForm id="shared-dictionary-form" v-model:name="name" v-model:icon="icon" @submit="form.create(friend.id)" />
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
import { computed, watch } from "vue";
import { createSharedDictionaryForm } from "../client/dictionary-form";
import type { Friend } from "../lib/types";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";
import DictionaryNameForm from "./DictionaryNameForm.vue";

const props = defineProps<{ open: boolean; friend: Friend }>();
const emit = defineEmits<{ close: []; created: [] }>();

const form = useScreen(createSharedDictionaryForm, () => emit("created"));
const { busy, error, ...fields } = fieldsOf(form);
const name = computed({ get: () => fields.name.value, set: form.setName });
const icon = computed({ get: () => fields.icon.value, set: form.setIcon });

watch(() => props.open, form.clear);
</script>
