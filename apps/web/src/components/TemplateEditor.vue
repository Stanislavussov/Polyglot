<template>
  <section class="card mt-6 space-y-6" aria-labelledby="template-title">
    <div>
      <h2 id="template-title" class="text-xl font-semibold">{{ t("web.template.title") }}</h2>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t("web.template.hint") }}
      </p>
    </div>

    <!-- Side by side where there is room, so a switch and what it adds are seen together; the card comes second on a
         phone, or its changing height would move the switches under the finger. -->
    <div v-if="fields" class="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <div role="group" aria-labelledby="template-title" class="grid gap-2">
          <label v-for="key in FIELD_KEYS" :key="key" class="choice">
            <input v-model="fields[key]" type="checkbox" class="size-5 shrink-0 accent-primary" @change="onToggle" />
            {{ t(`web.template.field.${key}`) }}
          </label>
        </div>
        <!-- The row keeps its height: "Saved" and Reset come and go without moving the card below. -->
        <div class="mt-3 flex min-h-12 flex-wrap items-center gap-3">
          <button v-if="custom" type="button" class="btn-secondary" @click="reset">{{ t("web.template.reset") }}</button>
          <span role="status" class="text-sm text-primary-soft-fg">{{ saved ? t("web.common.saved") : "" }}</span>
        </div>
        <p v-if="failed" role="alert" class="mt-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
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
    <p v-else-if="failed" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { settings } from "../lib/settings-store";
import type { TemplateFields, TemplateState, TranslateResult } from "../lib/types";
import LangBadge from "./LangBadge.vue";
import TranslationBlock from "./TranslationBlock.vue";
import WordHeadline from "./word/WordHeadline.vue";

const FIELD_KEYS: (keyof TemplateFields)[] = ["synonyms", "examples", "alternatives", "equivalentNote", "connotationWarning"];

const fields = ref<TemplateFields | null>(null);
const custom = ref(false);
const preview = ref<TranslateResult | null>(null);
const saved = ref(false);
const failed = ref(false);

function adopt(next: TemplateState): void {
  fields.value = { ...next.fields };
  custom.value = next.custom;
}

// Quick taps overlap: only the answer to the latest one may draw the card.
let previewSeq = 0;
async function refreshPreview(): Promise<void> {
  if (!fields.value) return;
  const seq = ++previewSeq;
  try {
    const next = await api.previewTemplate({ ...fields.value });
    if (seq === previewSeq) preview.value = next;
  } catch {
    if (seq === previewSeq) failed.value = true;
  }
}

// Writes go out one after another, so the last tap is also the last one stored.
let writes: Promise<void> = Promise.resolve();
let writeSeq = 0;
function write(action: () => Promise<TemplateState>): Promise<void> {
  const seq = ++writeSeq;
  saved.value = false;
  failed.value = false;
  writes = writes.then(async () => {
    try {
      const next = await action();
      if (seq !== writeSeq) return;
      adopt(next);
      saved.value = true;
    } catch {
      if (seq !== writeSeq) return;
      failed.value = true;
      // Show what is really stored, not a tick that was never saved.
      await api.template().then(adopt, () => undefined);
      await refreshPreview();
    }
  });
  return writes;
}

function onToggle(): void {
  const current = fields.value;
  if (!current) return;
  const next = { ...current };
  void refreshPreview();
  void write(() => api.saveTemplate(next));
}

async function reset(): Promise<void> {
  await write(() => api.resetTemplate());
  await refreshPreview();
}

onMounted(async () => {
  try {
    adopt(await api.template());
    await refreshPreview();
  } catch {
    failed.value = true;
  }
});

// The sample card is written in the interface language, which the form above can change.
watch(() => settings.value?.interfaceLang, refreshPreview);
</script>
