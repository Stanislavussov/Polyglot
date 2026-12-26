<template>
  <BottomSheet :open="open" @close="report.close">
    <template #title>{{ t("web.report.title") }}</template>
    <form id="report-form" class="space-y-6" @submit.prevent="report.send" @paste="onPaste">
      <p class="text-sm text-ink-muted">{{ t("web.report.hint") }}</p>
      <fieldset>
        <legend class="mb-2 text-sm font-medium">{{ t("web.report.typeLabel") }}</legend>
        <div class="flex flex-wrap gap-2">
          <label v-for="option in TYPES" :key="option" :class="CHOICE">
            <input v-model="type" type="radio" name="report-type" class="size-5 shrink-0" :value="option" />
            {{ t(`web.report.type.${option}`) }}
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend class="mb-2 text-sm font-medium">{{ t("web.report.areaLabel") }}</legend>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label v-for="option in ISSUE_AREAS" :key="option" :class="CHOICE">
            <input v-model="area" type="radio" name="report-area" class="size-5 shrink-0" :value="option" required />
            <span class="min-w-0">{{ t(`web.report.area.${option}`) }}</span>
          </label>
        </div>
      </fieldset>

      <div>
        <label class="mb-1 block text-sm font-medium" for="report-description">{{ t("web.report.description") }}</label>
        <p id="report-description-hint" class="mb-2 text-sm text-ink-muted">{{ t("web.report.descriptionHint") }}</p>
        <textarea
          id="report-description"
          v-model="description"
          class="field min-h-40"
          aria-describedby="report-description-hint"
          :maxlength="MAX_DESCRIPTION_LENGTH"
          required
        />
        <p v-if="description.length > MAX_DESCRIPTION_LENGTH * 0.9" class="mt-1 text-right text-sm text-ink-muted">
          {{ description.length }}/{{ MAX_DESCRIPTION_LENGTH }}
        </p>
      </div>

      <div class="space-y-2">
        <div v-if="screenshot" class="flex items-start gap-3">
          <img :src="screenshot.url" :alt="t('web.report.screenshotAlt')" class="max-h-48 min-w-0 max-w-full rounded-xl border border-line object-contain" />
          <button
            type="button"
            class="btn-secondary min-h-11 w-11 shrink-0 px-0"
            :aria-label="t('web.report.screenshotRemove')"
            :title="t('web.report.screenshotRemove')"
            @click="report.detach"
          >
            <X class="size-5" aria-hidden="true" />
          </button>
        </div>
        <template v-else>
          <!-- The real file input stays in the tab order (sr-only, not hidden), and the label is its visible face. -->
          <input id="report-screenshot" type="file" accept="image/*" class="peer sr-only" @change="onFileChosen" />
          <label for="report-screenshot" :class="['btn-secondary cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-primary', preparing && 'opacity-60']">
            <ImagePlus class="size-5" aria-hidden="true" />{{ t("web.report.screenshot") }}
          </label>
          <p class="text-sm text-ink-muted">{{ t("web.report.screenshotHint") }}</p>
        </template>
        <p v-if="screenshotFailed" role="alert" class="text-sm text-danger">{{ t("web.report.screenshotFailed") }}</p>
      </div>

      <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    </form>
    <template #footer>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" @click="report.close">{{ t("web.report.cancel") }}</button>
        <button type="submit" form="report-form" class="btn-primary" :disabled="!canSend(report.get())">{{ t("web.report.send") }}</button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { ImagePlus, X } from "lucide-vue-next";
import { computed, onBeforeUnmount } from "vue";
import { canSend } from "../client/report";
import { ISSUE_AREAS, MAX_DESCRIPTION_LENGTH, pastedImage } from "../lib/report";
import type { IssueType } from "../lib/types";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { fieldsOf } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";

const TYPES: IssueType[] = ["bug", "suggestion", "other"];
const CHOICE = "choice gap-2";

const { report } = client;
const { open, screenshot, preparing, screenshotFailed, failed } = fieldsOf(report);
const type = computed({ get: () => report.get().type, set: (type) => report.write({ type }) });
const area = computed({ get: () => report.get().area, set: (area) => report.write({ area }) });
const description = computed({
  get: () => report.get().description,
  set: (description) => report.write({ description }),
});

function onFileChosen(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void report.attach(file);
}

function onPaste(event: ClipboardEvent): void {
  const image = pastedImage([...(event.clipboardData?.files ?? [])]);
  if (!image) return;
  event.preventDefault();
  void report.attach(image);
}

onBeforeUnmount(report.detach);
</script>
