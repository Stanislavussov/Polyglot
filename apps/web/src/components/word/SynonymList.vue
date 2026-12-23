<template>
  <!-- Named on screen, not only for screen readers: bare chips read as more translations.
       The label sits above the chips, like the part of speech above a word. -->
  <div v-if="synonyms.length > 0">
    <p :id="labelId" class="word-label">{{ t("web.translate.synonyms") }}</p>
    <ul class="flex flex-wrap gap-2" :aria-labelledby="labelId">
      <li v-for="synonym in synonyms" :key="synonym" :class="{ 'stream-in': stream }" class="flex">
        <button
          v-if="pickable"
          type="button"
          class="word-chip word-chip-link"
          :title="t('web.translate.searchSynonym', { text: synonym })"
          :aria-label="t('web.translate.searchSynonym', { text: synonym })"
          @click="emit('pick', synonym)"
        >
          {{ synonym }}
        </button>
        <span v-else class="word-chip">{{ synonym }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useId } from "vue";
import { t } from "../../lib/i18n";

/** `pickable`: each synonym is a button that asks for its own card (the translate page). */
defineProps<{ synonyms: string[]; stream?: boolean; pickable?: boolean }>();
const emit = defineEmits<{ pick: [synonym: string] }>();
const labelId = useId();
</script>
