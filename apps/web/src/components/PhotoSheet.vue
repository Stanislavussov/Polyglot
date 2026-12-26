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

  <BottomSheet :open="open" panel-class="sm:max-w-3xl" @close="close">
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
          @click="picking = !picking"
        >
          <LangFlag v-if="language" class="!size-5" :code="language" />
          <ScanSearch v-else class="size-5 shrink-0" aria-hidden="true" />
          <span class="min-w-0 break-words">{{ languageLabel }}</span>
          <ChevronDown class="size-4 shrink-0" aria-hidden="true" />
        </button>
        <LangBadge v-else-if="wordsPanel?.pageLang" class="px-3" :code="wordsPanel.pageLang" />
        <span v-else />
        <div class="flex shrink-0 gap-1">
          <button v-for="tab in tabs" :key="tab.mode" type="button" :class="TAB" :aria-label="tab.name" :title="tab.name" :aria-pressed="mode === tab.mode" @click="show(tab.mode)">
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
          <button type="button" class="btn-secondary" @click="picking = true">{{ t("web.photo.otherLanguage") }}</button>
        </div>
        <div v-else-if="question.length > 0" role="status" class="space-y-3 rounded-2xl bg-surface-muted px-4 py-3">
          <p class="text-base">{{ t("web.photo.isIt", { lang: languageName(question[0]!) }) }}</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-primary" @click="agree">{{ t("web.photo.yes") }}</button>
            <button v-for="code in otherGuesses" :key="code" type="button" class="btn-secondary" @click="read(code)">
              <LangFlag :code="code" />{{ languageName(code) }}
            </button>
            <button type="button" class="btn-secondary" @click="picking = true">{{ t("web.photo.otherLanguage") }}</button>
          </div>
        </div>
      </PhotoTranslation>
      <PhotoWords v-if="opened.has('words')" v-show="mode === 'words'" ref="wordsPanel" :key="`words ${photo.url}`" :photo="photo" @locked="onWordsLocked" />
    </template>

    <template #footer>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" class="btn-secondary min-h-11" :disabled="preparing || busy" @click="picker?.click()">{{ t("web.photo.another") }}</button>
        <button v-if="mode === 'words' && wordsPanel?.canSave && wordsPanel.words.length > 0" type="button" class="btn-primary min-h-11" :disabled="wordsPanel.chosen.length === 0" @click="wordsPanel.save()">
          {{ t("web.photo.save", { count: wordsPanel.chosen.length }) }}
        </button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Camera, ChevronDown, Languages, ScanSearch, WholeWord } from "lucide-vue-next";
import { DialogTitle } from "reka-ui";
import { computed, nextTick, ref, shallowRef, useTemplateRef } from "vue";
import { t } from "../lib/i18n";
import { refreshMe } from "../lib/me-store";
import { featureAccess, needsPlan, showPlansFor, usePaidFeature } from "../lib/paid-features";
import { type PreparedPhoto, preparePhoto } from "../lib/photo-prepare";
import { languageName } from "../lib/settings-store";
import { usePhotoTranslation } from "../lib/use-photo-translation";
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

type Mode = "translate" | "words";

const TAB =
  "state-layer relative grid size-11 shrink-0 place-items-center rounded-full text-ink-muted aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-fg";

const picker = useTemplateRef<HTMLInputElement>("picker");
const languageButton = useTemplateRef<HTMLButtonElement>("languageButton");
const wordsPanel = useTemplateRef<InstanceType<typeof PhotoWords>>("wordsPanel");
const open = ref(false);
const photo = shallowRef<PreparedPhoto | null>(null);
const preparing = ref(false);
const badFile = ref(false);
const picking = ref(false);
const mode = ref<Mode>("translate");
/** The tabs seen for this photo: each asks the AI only when first opened, and keeps its answer after. */
const opened = ref(new Set<Mode>());
let round = 0;

const { gate, nameOf, press } = usePaidFeature("photoTranslate", () => featureAccess("photoTranslate"), showPlansFor);
const { result, busy, errorKey, limit, language, question, translate, confirm, reset } = usePhotoTranslation((id) => {
  // The plan ended while the page stood open: the words are still theirs, unless they went with it.
  if (wordsAccess.value === "ok") enter("words");
  else close();
  showPlansFor(id);
});

/** The plan ended while the page stood open. */
function onWordsLocked(): void {
  close();
  void refreshMe();
  showPlansFor("photo");
}

const wordsAccess = computed(() => featureAccess("photo"));
const wordsLocked = computed(() => needsPlan("photo"));
const tabs = computed(() => {
  const words = t("web.photo.modeWords");
  return [
    { mode: "translate" as const, icon: Languages, name: nameOf(t("web.photo.modeTranslate")), gem: gate.value.gem, shown: gate.value.shown },
    { mode: "words" as const, icon: WholeWord, name: wordsLocked.value ? `${words}. ${t("web.explore.locked")}` : words, gem: wordsLocked.value !== null, shown: wordsAccess.value !== "off" },
  ].filter(({ shown }) => shown);
});
/** Nothing in the sheet is theirs yet: the button then opens the plans, not an empty photo. */
const locked = computed(() => (tabs.value.every(({ gem }) => gem) ? (wordsLocked.value ?? "photoTranslate") : null));
const name = computed(() => (locked.value ? `${t("web.photo.open")}. ${t("web.explore.locked")}` : t("web.photo.open")));
// A language the browser has no name for would be a button with a bare code on it; the full search is next to it.
const otherGuesses = computed(() => question.value.slice(1).filter((code) => languageName(code) !== code));
const languageLabel = computed(() => (language.value ? languageName(language.value) : t("web.photo.language")));

function enter(next: Mode): void {
  mode.value = next;
  picking.value = false;
  if (!photo.value || opened.value.has(next)) return;
  opened.value.add(next);
  if (next === "translate") void translate(photo.value.jpeg);
}

function show(next: Mode): void {
  if (next === "translate") press(() => enter(next));
  else if (wordsLocked.value) showPlansFor(wordsLocked.value);
  else enter(next);
}

async function read(code: string | null): Promise<void> {
  picking.value = false;
  if (photo.value) void translate(photo.value.jpeg, code);
  await focusLanguage();
}

/** The list or the question that had the focus is gone; the language it settled is the nearest thing to it. */
const focusLanguage = () => nextTick(() => languageButton.value?.focus());

function agree(): void {
  confirm();
  void focusLanguage();
}

function clear(): void {
  round++;
  reset();
  photo.value = null;
  opened.value = new Set();
  picking.value = false;
  preparing.value = false;
  badFile.value = false;
}

function close(): void {
  open.value = false;
  clear();
}

async function onPicked(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Cleared, so picking the same photo again is a change again.
  input.value = "";
  if (!file) return;
  const again = open.value ? mode.value : null;
  clear();
  const mine = round;
  open.value = true;
  preparing.value = true;
  try {
    const prepared = await preparePhoto(file);
    if (mine !== round) return;
    photo.value = prepared;
    // The learner starts where the photo already gives them something.
    const open = tabs.value.filter(({ gem }) => !gem).map((tab) => tab.mode);
    const first = again && open.includes(again) ? again : open[0];
    if (first) enter(first);
  } catch {
    if (mine === round) badFile.value = true;
  } finally {
    if (mine === round) preparing.value = false;
  }
}
</script>
