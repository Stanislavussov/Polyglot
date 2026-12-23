<template>
  <SettingsRow v-model:open="open" :icon="LayoutList" :title="t('web.template.title')">
    <div class="space-y-6">
      <p class="text-sm text-ink-muted">{{ t("web.template.hint") }}</p>

      <!-- Side by side where there is room, so a switch and what it adds are seen together; the card comes second on a
           phone, or its changing height would move the switches under the finger. -->
      <div v-if="fields" class="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <TemplateChoices :fields="fields" @change="set" />
          <!-- The row keeps its height: "Saved" and Reset come and go without moving the card below. -->
          <div class="mt-3 flex min-h-12 flex-wrap items-center gap-3">
            <button v-if="custom" type="button" class="btn-secondary" :disabled="saving" @click="reset">{{ t("web.template.reset") }}</button>
            <span role="status" class="text-sm text-primary-soft-fg">{{ saved ? t("web.common.saved") : "" }}</span>
          </div>
        </div>

        <div v-if="preview" class="min-w-0 rounded-xl border border-dashed border-line p-4">
          <h3 class="text-sm font-semibold text-ink-muted">{{ t("web.template.preview") }}</h3>
          <LangBadge class="mt-2" :code="preview.sourceLang" />
          <WordHeadline class="mt-1" as="p" :text="preview.original" :emoji="preview.emoji" />
          <div class="mt-3 rounded-xl bg-surface-muted px-4">
            <TranslationBlock v-for="translation in preview.translations" :key="translation.lang" class="py-4" :translation="translation" part="fold" expanded />
          </div>
        </div>
      </div>
      <p v-if="failed || previewFailed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    </div>
  </SettingsRow>
</template>

<script setup lang="ts">
import { LayoutList } from "lucide-vue-next";
import { onMounted, ref, watch } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { settings } from "../lib/settings-store";
import type { TranslateResult } from "../lib/types";
import { useCardTemplate } from "../lib/use-card-template";
import LangBadge from "./LangBadge.vue";
import SettingsRow from "./SettingsRow.vue";
import TemplateChoices from "./TemplateChoices.vue";
import TranslationBlock from "./TranslationBlock.vue";
import WordHeadline from "./word/WordHeadline.vue";

const { fields, custom, failed, saving, load, set, reset } = useCardTemplate();
const preview = ref<TranslateResult | null>(null);
const previewFailed = ref(false);
const saved = ref(false);
const open = ref(false);
// "Saved" belongs to the visit that saved.
watch(open, () => (saved.value = false));
watch(saving, (busy) => (saved.value = !busy && !failed.value));

// Quick taps overlap: only the answer to the latest one may draw the card.
let previewSeq = 0;
async function refreshPreview(): Promise<void> {
  if (!fields.value) return;
  const seq = ++previewSeq;
  previewFailed.value = false;
  try {
    const next = await api.previewTemplate({ ...fields.value });
    if (seq === previewSeq) preview.value = next;
  } catch {
    if (seq === previewSeq) previewFailed.value = true;
  }
}

// Also when a failed save puts the stored choice back. The sample is written in the interface language, which Settings can change.
watch([fields, () => settings.value?.interfaceLang], refreshPreview);
onMounted(load);
</script>
