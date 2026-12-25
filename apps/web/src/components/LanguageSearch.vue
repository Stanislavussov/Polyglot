<template>
  <!-- As tall with one language found as with all of them: the sheet must not jump while a name is typed. -->
  <div class="min-h-[60dvh] space-y-4">
    <label class="relative block">
      <span class="sr-only">{{ t("web.photo.searchLanguage") }}</span>
      <Search class="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
      <input ref="field" v-model="typed" type="search" autocomplete="off" class="field pl-12" :placeholder="t('web.photo.searchLanguage')" />
    </label>
    <button v-if="!typed.trim()" type="button" :class="ROW" @click="emit('pick', null)">
      <ScanSearch class="size-5 shrink-0" aria-hidden="true" />{{ t("web.photo.detect") }}
    </button>
    <section v-for="group in groups" :key="group.title" :aria-label="group.title">
      <h3 class="px-3 pb-1 text-sm font-semibold text-ink-muted">{{ group.title }}</h3>
      <ul>
        <li v-for="language in group.languages" :key="language.code">
          <button type="button" :class="ROW" :aria-current="language.code === current || undefined" @click="emit('pick', language.code)">
            <LangFlag class="!size-5" :code="language.code" />
            <span class="min-w-0 flex-1 break-words">{{ language.name }}</span>
            <Check v-if="language.code === current" class="size-5 shrink-0 text-primary" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </section>
    <p v-if="groups.length === 0" role="status" class="px-3 text-base text-ink-muted">{{ t("web.photo.noLanguage") }}</p>
  </div>
</template>

<script setup lang="ts">
import { Check, ScanSearch, Search } from "lucide-vue-next";
import { computed, onMounted, ref, useTemplateRef } from "vue";
import { lang, t } from "../lib/i18n";
import { languageName, settings } from "../lib/settings-store";
import { unlistedLanguageName } from "../lib/unlisted-language";
import { findLanguages, type NamedLanguage, WORLD_LANGUAGES } from "../lib/world-languages";
import LangFlag from "./LangFlag.vue";

defineProps<{ current: string | null }>();
const emit = defineEmits<{ pick: [code: string | null] }>();

const ROW = "state-layer flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-base";

const field = useTemplateRef<HTMLInputElement>("field");
const typed = ref("");

function named(code: string): NamedLanguage {
  const [name, english] = [languageName(code), unlistedLanguageName(code, "en")];
  // A browser without the name in the learner's language gives the bare code back.
  return { code, name: name === code ? english : name, aliases: [unlistedLanguageName(code, code), english] };
}
const own = computed(() => (settings.value?.learningLangs ?? []).map(named));
const others = computed(() =>
  WORLD_LANGUAGES.filter((code) => !own.value.some((language) => language.code === code))
    .map(named)
    .filter((language) => language.name !== language.code)
    .sort((a, b) => a.name.localeCompare(b.name, lang.value)),
);
const groups = computed(() =>
  [
    { title: t("web.photo.yourLanguages"), languages: findLanguages(typed.value, own.value) },
    { title: t("web.photo.allLanguages"), languages: findLanguages(typed.value, others.value) },
  ].filter((group) => group.languages.length > 0),
);

// The list takes the place of the photo, and the button that opened it is out of reach of the next Tab.
onMounted(() => field.value?.focus({ preventScroll: true }));
</script>
