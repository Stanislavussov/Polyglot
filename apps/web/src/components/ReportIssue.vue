<template>
  <section class="card mt-6 space-y-4" aria-labelledby="report-title">
    <h2 id="report-title" class="text-xl font-semibold">{{ t("web.report.title") }}</h2>
    <p class="text-base text-ink-muted">{{ t("web.report.hint") }}</p>
    <p v-if="sent" role="status" class="text-sm text-primary-soft-fg">{{ t("web.report.sent") }}</p>
    <button type="button" class="btn-secondary" @click="openForm">
      <MessageSquarePlus class="size-5" aria-hidden="true" />{{ t("web.report.open") }}
    </button>

    <!-- A sheet, so the long form never pushes the settings below it around. -->
    <BottomSheet :open="open" @close="open = false">
      <template #title>{{ t("web.report.title") }}</template>
      <form id="report-form" class="space-y-6" @submit.prevent="send" @paste="onPaste">
        <fieldset>
          <legend class="mb-2 text-sm font-medium">{{ t("web.report.typeLabel") }}</legend>
          <div class="flex flex-wrap gap-2">
            <label v-for="option in TYPES" :key="option" :class="CHOICE">
              <input v-model="type" type="radio" name="report-type" class="size-5 shrink-0" :value="option" />
              {{ t(`web.report.type.${option}`) }}
            </label>
          </div>
        </fieldset>

        <!-- Nothing is picked up front: a guessed area would send the report to the wrong person. -->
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
          <div v-if="preview" class="flex items-start gap-3">
            <img :src="preview" :alt="t('web.report.screenshotAlt')" class="max-h-48 min-w-0 max-w-full rounded-xl border border-line object-contain" />
            <button
              type="button"
              class="btn-secondary min-h-11 w-11 shrink-0 px-0"
              :aria-label="t('web.report.screenshotRemove')"
              :title="t('web.report.screenshotRemove')"
              @click="setScreenshot(null)"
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
          <button type="button" class="btn-secondary" @click="open = false">{{ t("web.report.cancel") }}</button>
          <button type="submit" form="report-form" class="btn-primary" :disabled="!ready">{{ t("web.report.send") }}</button>
        </div>
      </template>
    </BottomSheet>
  </section>
</template>

<script setup lang="ts">
import { ImagePlus, MessageSquarePlus, X } from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { asksForFeedback } from "../lib/feedback-link";
import { t } from "../lib/i18n";
import { ISSUE_AREAS, MAX_DESCRIPTION_LENGTH, pastedImage, prepareScreenshot, toBase64 } from "../lib/report";
import type { IssueArea, IssueType } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";

const TYPES: IssueType[] = ["bug", "suggestion", "other"];
const CHOICE =
  "choice gap-2";

const open = ref(false);
const type = ref<IssueType>("bug");
const area = ref<IssueArea | null>(null);
const description = ref("");
const screenshot = ref<Blob | null>(null);
const preview = ref<string | null>(null);
const preparing = ref(false);
const screenshotFailed = ref(false);
const sending = ref(false);
const sent = ref(false);
const failed = ref(false);

const ready = computed(
  () => !sending.value && !preparing.value && area.value !== null && description.value.trim().length > 0,
);

function openForm(): void {
  sent.value = false;
  failed.value = false;
  open.value = true;
}

function setScreenshot(blob: Blob | null): void {
  if (preview.value) URL.revokeObjectURL(preview.value);
  screenshot.value = blob;
  preview.value = blob ? URL.createObjectURL(blob) : null;
}

async function attach(file: File): Promise<void> {
  preparing.value = true;
  screenshotFailed.value = false;
  try {
    setScreenshot(await prepareScreenshot(file));
  } catch {
    screenshotFailed.value = true;
  } finally {
    preparing.value = false;
  }
}

function onFileChosen(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void attach(file);
}

function onPaste(event: ClipboardEvent): void {
  const image = pastedImage([...(event.clipboardData?.files ?? [])]);
  if (!image) return;
  event.preventDefault();
  void attach(image);
}

async function send(): Promise<void> {
  if (!ready.value || area.value === null) return;
  sending.value = true;
  failed.value = false;
  try {
    await api.report({
      type: type.value,
      area: area.value,
      description: description.value.trim(),
      ...(screenshot.value ? { screenshot: await toBase64(screenshot.value) } : {}),
    });
    open.value = false;
    sent.value = true;
    area.value = null;
    description.value = "";
    setScreenshot(null);
  } catch {
    failed.value = true;
  } finally {
    sending.value = false;
  }
}

// From the sign-in page's invitation; the address is cleaned so a reload does not open the form again.
onMounted(() => {
  if (!asksForFeedback(window.location.pathname + window.location.search)) return;
  window.history.replaceState(null, "", window.location.pathname);
  type.value = "suggestion";
  openForm();
});
onBeforeUnmount(() => setScreenshot(null));
</script>
