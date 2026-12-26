<template>
  <div class="mt-6 gap-10 lg:grid lg:grid-cols-[13rem_1fr]">
    <SelectField id="settings-tab" class="sm:hidden" label="Settings of" :model-value="active.key" :options="tabOptions" @update:model-value="openTab" />
    <nav class="hidden flex-wrap gap-1 sm:flex lg:flex-col lg:flex-nowrap" aria-label="Settings">
      <a
        v-for="tab in SETTINGS_TABS"
        :key="tab.key"
        :href="settingsHref(tab)"
        :aria-current="tab.key === active.key ? 'true' : undefined"
        class="flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 lg:min-h-9"
        :class="tab.key === active.key ? 'bg-indigo-50 font-medium text-indigo-700' : 'text-gray-700 hover:bg-gray-100'"
      >
        {{ tab.label }}
      </a>
    </nav>

    <section class="mt-6 max-w-2xl lg:mt-0">
      <h2 class="text-lg font-semibold text-gray-900">{{ active.label }}</h2>
      <p class="mb-6 mt-1 text-sm text-gray-600">{{ active.about }}</p>

      <!-- These three choose from a live list of models, which the plain form cannot show. -->
      <TtsSettingsForm v-if="active.key === 'tts'" />
      <SttSettingsForm v-else-if="active.key === 'stt'" />
      <MentorSettingsForm v-else-if="active.key === 'mentor'" />
      <p v-else-if="loading" class="text-sm text-gray-600">Loading...</p>
      <AlertMessage v-else-if="loadError" role="alert">{{ loadError }}</AlertMessage>
      <form v-else class="space-y-6" @submit.prevent="save">
        <div v-for="field in fields" :key="field.key">
          <div v-if="typeof field.value === 'boolean'" class="flex items-start gap-3">
            <input
              :id="`s-${field.key}`"
              v-model="form[field.key]"
              :name="field.key"
              type="checkbox"
              :aria-describedby="`about-${field.key}`"
              class="mt-0.5 size-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            <div>
              <label :for="`s-${field.key}`" class="block text-sm font-medium text-gray-900">{{ field.label }}<span v-if="field.unused" class="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Changes nothing today</span></label>
              <p :id="`about-${field.key}`" class="text-sm text-gray-600">{{ field.about }}</p>
            </div>
          </div>
          <template v-else>
            <label :for="`s-${field.key}`" class="block text-sm font-medium text-gray-900">{{ field.label }}<span v-if="field.unused" class="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Changes nothing today</span></label>
            <p :id="`about-${field.key}`" class="text-sm text-gray-600">{{ field.about }}</p>
            <select
              v-if="field.options"
              :id="`s-${field.key}`"
              v-model="form[field.key]"
              :name="field.key"
              :aria-describedby="`about-${field.key}`"
              :class="INPUT"
            >
              <option v-for="option in field.options" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
            <input
              v-else
              :id="`s-${field.key}`"
              v-model="form[field.key]"
              :name="field.key"
              :type="typeof field.value === 'number' ? 'number' : 'text'"
              step="any"
              :aria-describedby="`about-${field.key}`"
              :class="INPUT"
            />
          </template>
        </div>

        <AlertMessage v-if="saveError" role="alert">{{ saveError }}</AlertMessage>
        <AlertMessage v-if="success" tone="success" role="status">Saved</AlertMessage>
        <AppButton type="submit" class="w-full sm:w-auto">Save</AppButton>
      </form>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { settings } from "../lib/api";
import {
  SETTINGS_TABS,
  type SettingsField,
  type SettingsGroup,
  type SettingsTab,
  settingsHref,
  settingsPlace,
} from "../lib/settings-catalog";
import MentorSettingsForm from "./MentorSettingsForm.vue";
import SttSettingsForm from "./SttSettingsForm.vue";
import TtsSettingsForm from "./TtsSettingsForm.vue";
import AlertMessage from "./ui/AlertMessage.vue";
import AppButton from "./ui/AppButton.vue";
import SelectField from "./ui/SelectField.vue";

type SettingsValue = string | number | boolean;
type SettingsRecord = Record<string, SettingsValue>;
type ShownField = SettingsField & { value: SettingsValue };

const INPUT =
  "mt-2 w-full max-w-md rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

const active = ref<SettingsTab>(SETTINGS_TABS[0] as SettingsTab);
const tabOptions = SETTINGS_TABS.map(({ key, label }) => ({ value: key, label }));

function openTab(key: string): void {
  const tab = SETTINGS_TABS.find((candidate) => candidate.key === key);
  if (tab) location.assign(settingsHref(tab));
}
const form = reactive<SettingsRecord>({});
const original = ref<SettingsRecord>({});
const loading = ref(false);
const loadError = ref("");
const saveError = ref("");
const success = ref(false);

const fields = computed<ShownField[]>(() =>
  Object.entries(original.value).map(([key, value]) => ({
    // A setting the API gained first is still shown and saved, under its own key.
    ...(active.value.fields.find((field) => field.key === key) ?? { key, label: key, about: "" }),
    value,
  })),
);

function toRecord(value: object): SettingsRecord {
  const record: SettingsRecord = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
      record[key] = item;
    }
  }
  return record;
}

function syncForm(data: SettingsRecord): void {
  for (const key of Object.keys(form)) {
    delete form[key];
  }
  for (const [key, value] of Object.entries(data)) {
    form[key] = value;
  }
}

async function loadTab(group: SettingsGroup): Promise<void> {
  // TtsSettingsForm/SttSettingsForm load and save themselves; running the generic
  // loader for them would fetch a shape this component cannot render.
  if (group === "tts" || group === "stt" || group === "mentor") return;
  loading.value = true;
  loadError.value = "";
  saveError.value = "";
  success.value = false;
  try {
    let data: SettingsRecord;
    if (group === "ai-defaults") data = toRecord(await settings.aiDefaults.get());
    else if (group === "notifications") data = toRecord(await settings.notifications.get());
    else if (group === "srs") data = toRecord(await settings.srs.get());
    else if (group === "dictionary") data = toRecord(await settings.dictionary.get());
    else if (group === "motivation") data = toRecord(await settings.motivation.get());
    else data = toRecord(await settings.videoVocabulary.get());

    // The answer for a tab that was left must not land in the form of the next one.
    if (group !== active.value.key) return;
    original.value = data;
    syncForm(data);
    loading.value = false;
  } catch {
    if (group !== active.value.key) return;
    loadError.value = "The settings did not load";
    loading.value = false;
  }
}

function valueFor(key: string): SettingsValue {
  const value = form[key];
  const originalValue = original.value[key];
  if (typeof originalValue === "number") {
    return Number(value);
  }
  if (typeof originalValue === "boolean") {
    return Boolean(value);
  }
  return String(value ?? "");
}

function currentPayload(): SettingsRecord {
  const payload: SettingsRecord = {};
  for (const key of Object.keys(original.value)) {
    payload[key] = valueFor(key);
  }
  return payload;
}

async function save(): Promise<void> {
  saveError.value = "";
  success.value = false;
  const payload = currentPayload();
  const { key } = active.value;

  try {
    if (key === "ai-defaults") {
      await settings.aiDefaults.update({
        maxTokens: Number(payload.maxTokens),
        temperature: Number(payload.temperature),
        frequencyPenalty: Number(payload.frequencyPenalty),
        maxRetries: Number(payload.maxRetries),
        requestTimeoutMs: Number(payload.requestTimeoutMs),
      });
    } else if (key === "notifications") {
      await settings.notifications.update({
        defaultTime: String(payload.defaultTime),
        defaultType: String(payload.defaultType),
        inactivityDays: Number(payload.inactivityDays),
        // Left out, the API would put its own number back over the stored one.
        ...("notificationTimesLimit" in payload && { notificationTimesLimit: Number(payload.notificationTimesLimit) }),
      });
    } else if (key === "srs") {
      await settings.srs.update({
        minEaseFactor: Number(payload.minEaseFactor),
        defaultEaseFactor: Number(payload.defaultEaseFactor),
      });
    } else if (key === "dictionary") {
      await settings.dictionary.update(payload);
    } else if (key === "motivation") {
      await settings.motivation.update({
        recordingEnabled: Boolean(payload.recordingEnabled),
        enabled: Boolean(payload.enabled),
        praiseEnabled: Boolean(payload.praiseEnabled),
        recoveryEnabled: Boolean(payload.recoveryEnabled),
        progressGoalsEnabled: Boolean(payload.progressGoalsEnabled),
        progressDayTaskReviews: Number(payload.progressDayTaskReviews),
        progressRhythmDays: Number(payload.progressRhythmDays),
      });
    } else {
      await settings.videoVocabulary.update({
        monthlyLimit: Number(payload.monthlyLimit),
        minPhrases: Number(payload.minPhrases),
        maxPhrases: Number(payload.maxPhrases),
        extractionModelId: String(payload.extractionModelId),
      });
    }
    if (key !== active.value.key) return;
    original.value = payload;
    success.value = true;
  } catch (err) {
    if (key !== active.value.key) return;
    saveError.value = err instanceof Error ? err.message : "Failed to save";
  }
}

/** The address says what is open, so a setting can be linked to and "back" works. The server renders without the hash. */
async function openFromAddress(): Promise<void> {
  const place = settingsPlace(location.hash);
  active.value = place?.tab ?? (SETTINGS_TABS[0] as SettingsTab);
  await loadTab(active.value.key);
  if (!place?.field) return;
  await nextTick();
  document.getElementById(`s-${place.field}`)?.focus();
}

onMounted(() => {
  window.addEventListener("hashchange", openFromAddress);
  void openFromAddress();
});
onBeforeUnmount(() => window.removeEventListener("hashchange", openFromAddress));
</script>
