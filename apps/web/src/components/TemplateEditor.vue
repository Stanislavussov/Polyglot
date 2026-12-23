<template>
  <SettingsRow v-model:open="open" :icon="LayoutList" :title="t('web.template.title')">
    <div class="space-y-6">
      <p class="text-sm text-ink-muted">{{ t("web.template.hint") }}</p>

      <template v-if="fields">
        <TemplateChoices :fields="fields" @change="choose" />

        <div v-if="preview" class="rounded-xl border border-dashed border-line p-4">
          <h3 class="text-sm font-semibold text-ink-muted">{{ t("web.template.preview") }}</h3>
          <WordHeadline class="mt-2" as="p" :text="preview.original" :emoji="preview.emoji" />
          <TranslationBlock v-for="translation in preview.translations" :key="translation.lang" class="mt-3" :translation="translation" />
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <button type="button" class="btn-primary" :disabled="busy" @click="saveFields">{{ t("web.common.save") }}</button>
          <button v-if="state?.custom" type="button" class="btn-secondary" :disabled="busy" @click="run(() => api.resetTemplate())">{{ t("web.template.reset") }}</button>
          <span v-if="saved" role="status" class="text-sm text-primary-soft-fg">{{ t("web.common.saved") }}</span>
        </div>
      </template>
      <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    </div>
  </SettingsRow>
</template>

<script setup lang="ts">
import { LayoutList } from "lucide-vue-next";
import { onMounted, ref, watch } from "vue";
import WordHeadline from "./word/WordHeadline.vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { TemplateFields, TemplateState, TranslateResult } from "../lib/types";
import SettingsRow from "./SettingsRow.vue";
import TemplateChoices from "./TemplateChoices.vue";
import TranslationBlock from "./TranslationBlock.vue";

const state = ref<TemplateState | null>(null);
const fields = ref<TemplateFields | null>(null);
const preview = ref<TranslateResult | null>(null);
const busy = ref(false);
const saved = ref(false);
const open = ref(false);
// "Saved" belongs to the visit that saved.
watch(open, () => (saved.value = false));
const failed = ref(false);

function adopt(next: TemplateState): void {
  state.value = next;
  fields.value = { ...next.fields };
}

async function refreshPreview(): Promise<void> {
  saved.value = false;
  if (!fields.value) return;
  try {
    preview.value = await api.previewTemplate({ ...fields.value });
  } catch {
    failed.value = true;
  }
}

function choose(next: TemplateFields): void {
  fields.value = next;
  void refreshPreview();
}

async function run(action: () => Promise<TemplateState>): Promise<void> {
  busy.value = true;
  saved.value = false;
  failed.value = false;
  try {
    adopt(await action());
    await refreshPreview();
    saved.value = true;
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

function saveFields(): void {
  const current = fields.value;
  if (current) void run(() => api.saveTemplate({ ...current }));
}

onMounted(async () => {
  try {
    adopt(await api.template());
    await refreshPreview();
  } catch {
    failed.value = true;
  }
});
</script>
