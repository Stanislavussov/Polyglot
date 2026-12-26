<template>
  <section>
    <h1 class="page-title">{{ t("web.settings.title") }}</h1>

    <form v-if="settings" class="card mt-6 space-y-6" @submit.prevent="form.save">
      <div>
        <label class="mb-1 block text-sm font-medium" for="interface-lang">{{ t("web.settings.interfaceLang") }}</label>
        <AppSelect
          id="interface-lang"
          v-model="interfaceLang"
          :options="settings.interfaceLanguages.map((code) => ({ value: code, label: languageName(code), lang: code }))"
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
            v-for="language in form.learnable()"
            :key="language.code"
            class="choice"
          >
            <input v-model="learningLangs" type="checkbox" class="size-5 shrink-0" :value="language.code" />
            <LangFlag :code="language.code" />{{ language.name }}
          </label>
        </div>
      </fieldset>

      <!-- Floats only once there is something to save: Settings is mostly opened for the rows below. -->
      <div :class="['flex flex-wrap items-center gap-3', { 'block-action': form.changed() || saving || saved }]">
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
      <SettingsRow :icon="MessageSquarePlus" :title="t('web.report.title')" @press="client.report.show" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { MessageSquarePlus } from "lucide-vue-next";
import { computed } from "vue";
import { createLanguagesForm } from "../client/languages-form";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { languageName, settings } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import AppSelect from "./AppSelect.vue";
import ExtensionConnections from "./ExtensionConnections.vue";
import GoalLevelSettings from "./GoalLevelSettings.vue";
import InstallApp from "./InstallApp.vue";
import LangFlag from "./LangFlag.vue";
import NotificationSettings from "./NotificationSettings.vue";
import SettingsRow from "./SettingsRow.vue";
import SignInMethods from "./SignInMethods.vue";
import TemplateEditor from "./TemplateEditor.vue";
import TestAccounts from "./TestAccounts.vue";
import ThemeSettings from "./ThemeSettings.vue";
import WordGameSettings from "./WordGameSettings.vue";

const form = useScreen(createLanguagesForm);
const { saving, saved, failed } = fieldsOf(form);
const interfaceLang = computed({
  get: () => form.get().interfaceLang,
  set: (interfaceLang) => form.choose({ interfaceLang }),
});
const nativeLang = computed({ get: () => form.get().nativeLang, set: (nativeLang) => form.choose({ nativeLang }) });
const learningLangs = computed({
  get: () => form.get().learningLangs,
  set: (learningLangs) => form.choose({ learningLangs }),
});
</script>
