<template>
  <section>
    <h1 class="page-title">{{ t("web.settings.title") }}</h1>

    <form v-if="settings" class="card mt-6 space-y-6" @submit.prevent="submit">
      <div>
        <label class="mb-1 block text-sm font-medium" for="interface-lang">{{ t("web.settings.interfaceLang") }}</label>
        <AppSelect
          id="interface-lang"
          v-model="interfaceLang"
          :options="settings.interfaceLanguages.map((code) => ({ value: code, label: label(code), lang: code }))"
        />
      </div>

      <div>
        <label class="mb-1 block text-sm font-medium" for="native-lang">{{ t("web.settings.nativeLang") }}</label>
        <AppSelect
          id="native-lang"
          v-model="nativeLang"
          :options="settings.languages.map((language) => ({ value: language.code, label: language.name, lang: language.code }))"
        />
      </div>

      <fieldset>
        <legend class="mb-2 text-sm font-medium">{{ t("web.settings.learningLangs") }}</legend>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label
            v-for="language in learnable"
            :key="language.code"
            class="choice"
          >
            <input v-model="learningLangs" type="checkbox" class="size-5 shrink-0" :value="language.code" />
            <LangFlag :code="language.code" />{{ language.name }}
          </label>
        </div>
      </fieldset>

      <!-- Floats only once there is something to save: Settings is mostly opened for the rows below. -->
      <div :class="['flex flex-wrap items-center gap-3', { 'block-action': changed || saving || saved }]">
        <p v-if="failed" role="alert" class="w-full rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ failed }}</p>
        <button type="submit" class="btn-primary" :disabled="saving || learningLangs.length === 0">{{ t("web.common.save") }}</button>
        <!-- Said only when it is what keeps Save off. -->
        <span v-if="learningLangs.length === 0" role="status" class="text-sm text-ink-muted">{{ t("web.settings.learningHint") }}</span>
        <span v-else-if="saved" role="status" class="text-sm text-primary-soft-fg">{{ t("web.common.saved") }}</span>
      </div>
    </form>
    <p v-else class="mt-6 text-sm text-ink-muted" role="alert">{{ t("web.common.error") }}</p>

    <!-- Everything else is one line each: found by its name, opened in a sheet, so the page stays short and still. -->
    <div v-if="settings" class="card mt-6 divide-y divide-line !py-2">
      <GoalLevelSettings />
      <NotificationSettings />
      <TemplateEditor />
      <ThemeSettings />
      <WordGameSettings />
      <SignInMethods />
      <InstallApp />
      <ExtensionConnections row>
        <a href="/extension/" class="btn-secondary">{{ t("web.lookup.customize") }}</a>
      </ExtensionConnections>
      <TestAccounts />
      <SettingsRow :icon="MessageSquarePlus" :title="t('web.report.title')" @press="reportOpen = true" />
    </div>
    <LegalLinks class="mt-4" />
  </section>
</template>

<script setup lang="ts">
import { MessageSquarePlus } from "lucide-vue-next";
import AppSelect from "./AppSelect.vue";
import LangFlag from "./LangFlag.vue";
import { computed, ref, watch } from "vue";
import { ApiError } from "../lib/api";
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import { t } from "../lib/i18n";
import { reportOpen } from "../lib/report-form";
import { languageName, saveSettings, settings } from "../lib/settings-store";
import ExtensionConnections from "./ExtensionConnections.vue";
import GoalLevelSettings from "./GoalLevelSettings.vue";
import InstallApp from "./InstallApp.vue";
import LegalLinks from "./LegalLinks.vue";
import NotificationSettings from "./NotificationSettings.vue";
import SettingsRow from "./SettingsRow.vue";
import SignInMethods from "./SignInMethods.vue";
import TemplateEditor from "./TemplateEditor.vue";
import TestAccounts from "./TestAccounts.vue";
import ThemeSettings from "./ThemeSettings.vue";
import WordGameSettings from "./WordGameSettings.vue";

const interfaceLang = ref(settings.value?.interfaceLang ?? "en");
const nativeLang = ref(settings.value?.nativeLang ?? "en");
const learningLangs = ref<string[]>([...(settings.value?.learningLangs ?? [])]);
// The server refuses a native language that is also learned (learning_is_native).
const learnable = computed(() => (settings.value?.languages ?? []).filter((language) => language.code !== nativeLang.value));
// The page may open on the cached settings; when the server's copy differs, an untouched form follows it.
// A form the learner already changed is left alone: their edit wins until they save.
let shown = snapshot();
function snapshot(): string {
  return JSON.stringify([interfaceLang.value, nativeLang.value, learningLangs.value]);
}
watch(settings, (fresh) => {
  if (!fresh) return;
  const incoming = JSON.stringify([fresh.interfaceLang, fresh.nativeLang, fresh.learningLangs]);
  // Just saved (the form already says this) or untouched: either way the form now stands for this copy.
  if (snapshot() !== incoming && snapshot() === shown) {
    interfaceLang.value = fresh.interfaceLang;
    nativeLang.value = fresh.nativeLang;
    learningLangs.value = [...fresh.learningLangs];
  }
  if (snapshot() === incoming) shown = incoming;
});
watch(nativeLang, (code) => {
  learningLangs.value = learningLangs.value.filter((learning) => learning !== code);
});
const changed = computed(() => {
  const now = settings.value;
  if (!now) return false;
  const langs = (codes: readonly string[]) => [...codes].sort().join();
  return (
    interfaceLang.value !== now.interfaceLang ||
    nativeLang.value !== now.nativeLang ||
    langs(learningLangs.value) !== langs(now.learningLangs)
  );
});
const saving = ref(false);
const saved = ref(false);
const failed = ref<string | null>(null);

function label(code: string): string {
  return languageName(code);
}

const REJECTIONS = new Set([
  "unknown_interface_lang",
  "unknown_native_lang",
  "unknown_learning_lang",
  "learning_is_native",
  "no_learning_langs",
  "too_many_learning_langs",
]);

// The server names why it refused (invalid_settings + reason); say that, not a bare "something went wrong".
function saveError(error: unknown): string {
  const reason = error instanceof ApiError && error.code === "invalid_settings" ? error.body.reason : undefined;
  return reason && REJECTIONS.has(reason)
    ? t(`web.settings.invalid.${reason}`, { max: MAX_LEARNING_LANGS })
    : t("web.common.error");
}

async function submit(): Promise<void> {
  saving.value = true;
  saved.value = false;
  failed.value = null;
  try {
    await saveSettings({
      interfaceLang: interfaceLang.value,
      nativeLang: nativeLang.value,
      learningLangs: learningLangs.value,
    });
    saved.value = true;
  } catch (error) {
    failed.value = saveError(error);
  } finally {
    saving.value = false;
  }
}
</script>
