<template>
  <button
    v-if="tabs.length > 0"
    type="button"
    class="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
    :aria-label="name"
    :title="name"
    :disabled="disabled"
    @click="locked ? showPlansFor(locked) : picker?.click()"
  >
    <Camera :class="['size-5', locked && 'opacity-60']" aria-hidden="true" />
  </button>
  <!-- No `capture`: a phone then offers both the camera and the photos already taken. -->
  <input ref="picker" type="file" accept="image/*" class="hidden" tabindex="-1" aria-hidden="true" @change="onPicked" />

  <BottomSheet :open="open" panel-class="sm:max-w-3xl" @close="screen.close">
    <template #header>
      <DialogTitle class="sr-only">{{ t("web.photo.open") }}</DialogTitle>
      <div class="flex min-w-0 flex-1 items-center justify-between gap-2">
        <button
          v-if="mode === 'translate'"
          ref="languageButton"
          type="button"
          class="state-layer inline-flex min-h-11 min-w-0 items-center gap-2 rounded-[1.375rem] px-3 text-base font-medium disabled:opacity-60"
          :aria-label="`${t('web.photo.language')}: ${languageLabel}`"
          :aria-expanded="picking"
          :disabled="!photo"
          @click="screen.togglePicking"
        >
          <LangFlag v-if="language" class="!size-5" :code="language" />
          <ScanSearch v-else class="size-5 shrink-0" aria-hidden="true" />
          <span class="truncate">{{ languageLabel }}</span>
          <ChevronDown class="size-4 shrink-0" aria-hidden="true" />
        </button>
        <LangBadge v-else-if="words?.get().pageLang" class="px-3" :code="words.get().pageLang" />
        <span v-else />
        <div class="flex shrink-0 gap-1">
          <button v-for="tab in tabs" :key="tab.mode" type="button" :class="TAB" :aria-label="tab.name" :title="tab.name" :aria-pressed="mode === tab.mode" @click="screen.show(tab.mode)">
            <component :is="tab.icon" class="size-5" aria-hidden="true" />
            <PaidBadge v-if="tab.gem" class="absolute right-0 top-0" />
          </button>
        </div>
      </div>
    </template>

    <MonsterLoader v-if="preparing" inline :label="t('web.common.loading')" />
    <p v-if="badFile" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.photo.badFile") }}</p>
    <LanguageSearch v-if="picking" :current="language" @pick="read" />
    <template v-if="photo">
      <PhotoTranslation v-if="opened.has('translate')" v-show="mode === 'translate' && !picking" :key="photo.url" :photo="photo" :blocks="result?.blocks ?? []" :lang="language ?? undefined" :busy="busy">
        <MonsterLoader v-if="busy" inline :label="t('web.photo.translating')" />
        <LimitNotice v-if="limit" reason="daily_ceiling" :reset-at="limit.resetAt" />
        <div v-else-if="errorKey" role="alert" class="space-y-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          <p>{{ t(errorKey) }}</p>
          <button type="button" class="btn-secondary" @click="screen.togglePicking">{{ t("web.photo.otherLanguage") }}</button>
        </div>
        <div v-else-if="question.length > 0" role="status" class="space-y-3 rounded-2xl bg-surface-muted px-4 py-3">
          <p class="text-base">{{ t("web.photo.isIt", { lang: languageName(question[0]!) }) }}</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-primary" @click="agree">{{ t("web.photo.yes") }}</button>
            <button v-for="code in otherGuesses" :key="code" type="button" class="btn-secondary" @click="read(code)">
              <LangFlag :code="code" />{{ languageName(code) }}
            </button>
            <button type="button" class="btn-secondary" @click="screen.togglePicking">{{ t("web.photo.otherLanguage") }}</button>
          </div>
        </div>
      </PhotoTranslation>
      <PhotoWords v-if="words" v-show="mode === 'words'" :key="`words ${photo.url}`" :photo="photo" :words="words" />
    </template>

    <template #footer>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" class="btn-secondary min-h-11" :disabled="preparing || busy" @click="picker?.click()">{{ t("web.photo.another") }}</button>
        <button v-if="mode === 'words' && words?.get().canSave && words.get().words.length > 0" type="button" class="btn-primary min-h-11" :disabled="chosen === 0" @click="words.save()">
          {{ t("web.photo.save", { count: chosen }) }}
        </button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Camera, ChevronDown, Languages, ScanSearch, WholeWord } from "lucide-vue-next";
import { DialogTitle } from "reka-ui";
import { computed, nextTick, useTemplateRef } from "vue";
import { createPhoto, type PhotoMode } from "../client/photo";
import { languageQuestion, photoLanguage } from "../client/photo-translation";
import { chosenWords } from "../client/photo-words";
import { t } from "../vue/i18n";
import { showPlansFor } from "../vue/paid-features";
import { languageName } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";
import LangBadge from "./LangBadge.vue";
import LangFlag from "./LangFlag.vue";
import LanguageSearch from "./LanguageSearch.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PaidBadge from "./PaidBadge.vue";
import PhotoTranslation from "./PhotoTranslation.vue";
import PhotoWords from "./PhotoWords.vue";

defineProps<{ disabled?: boolean }>();

const TAB =
  "state-layer relative grid size-11 shrink-0 place-items-center rounded-full text-ink-muted aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-fg";
const TABS: Record<PhotoMode, { icon: typeof Languages; label: string }> = {
  translate: { icon: Languages, label: "web.photo.modeTranslate" },
  words: { icon: WholeWord, label: "web.photo.modeWords" },
};

const picker = useTemplateRef<HTMLInputElement>("picker");
const languageButton = useTemplateRef<HTMLButtonElement>("languageButton");

const screen = useScreen(createPhoto);
const { open, photo, preparing, badFile, picking, mode, opened, words } = fieldsOf(screen);
const { result, busy, errorKey, limit } = fieldsOf(screen.translation);
const language = computed(() => photoLanguage(screen.translation.get()));
const question = computed(() => languageQuestion(screen.translation.get()));
const chosen = computed(() => (words.value ? chosenWords(words.value.get()).length : 0));

const nameOf = (label: string, gem: boolean): string => (gem ? `${t(label)}. ${t("web.explore.locked")}` : t(label));
const tabs = computed(() =>
  screen.tabs().map((tab) => ({ ...tab, icon: TABS[tab.mode].icon, name: nameOf(TABS[tab.mode].label, tab.gem) })),
);
const locked = computed(screen.locked);
const name = computed(() => nameOf("web.photo.open", locked.value !== null));
// A language the browser has no name for would be a button with a bare code on it; the full search is next to it.
const otherGuesses = computed(() => question.value.slice(1).filter((code) => languageName(code) !== code));
const languageLabel = computed(() => (language.value ? languageName(language.value) : t("web.photo.language")));

/** The list or the question that had the focus is gone; the language it settled is the nearest thing to it. */
const focusLanguage = () => nextTick(() => languageButton.value?.focus());

function read(code: string | null): void {
  screen.read(code);
  void focusLanguage();
}

function agree(): void {
  screen.confirm();
  void focusLanguage();
}

function onPicked(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Cleared, so picking the same photo again is a change again.
  input.value = "";
  if (file) void screen.take(file);
}
</script>
