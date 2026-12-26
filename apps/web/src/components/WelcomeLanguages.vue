<template>
  <div class="card">
    <label class="block text-sm font-medium" for="welcome-native">{{ t("web.welcome.native") }}</label>
    <AppSelect id="welcome-native" class="mt-1" :model-value="native" :options="nativeOptions" :placeholder="t('web.welcome.nativePick')" @update:model-value="(code) => emit('native', code)" />

    <div class="mt-6" role="group" aria-labelledby="welcome-learning">
      <h2 id="welcome-learning" data-heading tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.welcome.learning") }}</h2>
      <ul class="mt-4 grid grid-cols-2 gap-2 max-[359px]:grid-cols-1 sm:grid-cols-3">
        <li v-for="{ code, name } in learnable" :key="code">
          <button
            type="button"
            :class="['choice min-h-12 w-full gap-2.5 pl-3 pr-2 text-base font-medium max-[429px]:text-sm', learning.includes(code) && 'choice-on']"
            :aria-pressed="learning.includes(code)"
            @click="emit('toggle', code)"
          >
            <ChoiceFlag :code="code" :selected="learning.includes(code)" />
            <span class="min-w-0 flex-1 truncate">{{ name }}</span>
          </button>
        </li>
      </ul>
      <p v-if="tooMany" role="alert" class="mt-3 text-sm text-danger">{{ t("web.translate.maxLanguages", { max: MAX_LEARNING_LANGS }) }}</p>
    </div>
    <p v-if="failed" role="alert" class="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div class="page-action mt-6 flex justify-end">
      <button type="button" class="btn-primary" :disabled="busy || !native || learning.length === 0" @click="emit('next')">{{ t("web.welcome.next") }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { t } from "../vue/i18n";
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import { settings } from "../vue/settings";
import type { Language } from "../lib/types";
import AppSelect from "./AppSelect.vue";
import ChoiceFlag from "./ChoiceFlag.vue";

defineProps<{
  native: string | undefined;
  learning: readonly string[];
  learnable: readonly Language[];
  tooMany: boolean;
  busy: boolean;
  failed: boolean;
}>();
const emit = defineEmits<{ native: [code: string]; toggle: [code: string]; next: [] }>();

const nativeOptions = computed(() => (settings.value?.languages ?? []).map(({ code, name }) => ({ value: code, label: name, lang: code })));
</script>
