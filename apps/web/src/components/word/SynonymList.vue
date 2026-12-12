<template>
  <!-- Named on screen, not only for screen readers: bare chips read as more translations.
       The label sits above the chips, like the part of speech above a word. -->
  <div v-if="synonyms.length > 0">
    <!-- `lang`: two synonym lists share the answer group, so each says whose language it is in. -->
    <p :id="labelId" class="word-label">
      <template v-if="lang"><LangFlag :code="lang" class="mr-1.5" /><span class="sr-only">{{ languageName(lang) }}: </span></template>{{ t("web.translate.synonyms") }}
    </p>
    <ul class="flex flex-wrap gap-2" :aria-labelledby="labelId">
      <li v-for="synonym in synonyms" :key="synonym" class="word-chip" :class="{ 'stream-in': stream }">{{ synonym }}</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useId } from "vue";
import { t } from "../../lib/i18n";
import { languageName } from "../../lib/settings-store";
import LangFlag from "../LangFlag.vue";

defineProps<{ synonyms: string[]; stream?: boolean; lang?: string }>();
const labelId = useId();
</script>
