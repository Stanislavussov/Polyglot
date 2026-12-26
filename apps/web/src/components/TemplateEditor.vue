<template>
  <SettingsRow v-model:open="open" :icon="LayoutList" :title="t('web.template.title')">
    <div class="space-y-6">
      <p class="text-sm text-ink-muted">{{ t("web.template.hint") }}</p>

      <!-- The card comes last, or its changing height would move the switches under the finger. -->
      <div v-if="fields" class="space-y-3">
        <div>
          <TemplateChoices :fields="fields" @change="template.change" />
          <!-- The row keeps its height: "Saved" and Reset come and go without moving the card below. -->
          <div class="mt-3 flex min-h-12 flex-wrap items-center gap-3">
            <button v-if="custom" type="button" class="btn-secondary" :disabled="saving" @click="template.reset">{{ t("web.template.reset") }}</button>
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
import { createTemplateEditor } from "../client/card-template";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import LangBadge from "./LangBadge.vue";
import SettingsRow from "./SettingsRow.vue";
import TemplateChoices from "./TemplateChoices.vue";
import TranslationBlock from "./TranslationBlock.vue";
import WordHeadline from "./word/WordHeadline.vue";

const editor = useScreen(createTemplateEditor);
const { template } = editor;
const { fields, custom, failed, saving } = fieldsOf(template);
const { preview, previewFailed, saved } = fieldsOf(editor);
const open = ref(false);
watch(open, editor.opened);
onMounted(template.load);
</script>
