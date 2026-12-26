<template>
  <!-- The card template from Settings, one tap from the card it shapes: few learners look for it in Settings. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.template.title") }}</template>
    <div class="space-y-4">
      <p class="text-sm text-ink-muted">{{ t("web.template.hint") }}</p>
      <TemplateChoices v-if="fields" :fields="fields" @change="template.change" />
      <MonsterLoader v-else-if="!failed" compact :label="t('web.common.loading')" />
      <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <div role="status">
        <div v-if="missing.length > 0" class="space-y-3 rounded-2xl bg-surface-muted px-4 py-3 text-sm">
          <p>{{ t("web.template.nextCards") }}</p>
          <button type="button" class="btn-secondary" :disabled="saving" @click="emit('again')">{{ t("web.translate.translateAgain") }}</button>
        </div>
      </div>
      <button v-if="custom" type="button" class="filter-reset -ml-3" :disabled="saving" @click="template.reset">{{ t("web.template.reset") }}</button>
    </div>
  </BottomSheet>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { type CardTemplate, missingParts } from "../client/card-template";
import { t } from "../vue/i18n";
import { fieldsOf } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TemplateChoices from "./TemplateChoices.vue";

const props = defineProps<{ open: boolean; template: CardTemplate }>();
const emit = defineEmits<{ close: []; again: [] }>();
const { fields, custom, failed, saving } = fieldsOf(props.template);
const missing = computed(() => missingParts(props.template.get()));
</script>
