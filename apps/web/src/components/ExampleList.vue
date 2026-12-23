<template>
  <div v-if="examples.length > 0">
    <p v-if="titled" :id="labelId" class="word-label">{{ t("web.translate.examples") }}</p>
    <ul class="space-y-3 text-base" :aria-labelledby="titled ? labelId : undefined">
      <li v-for="example in examples" :key="example.target" :class="{ 'stream-in': stream }">
        <p class="font-medium"><StreamText v-if="stream" :text="example.target" /><template v-else>{{ example.target }}</template></p>
        <p v-if="example.native" class="text-ink-muted"><StreamText v-if="stream" :text="example.native" /><template v-else>{{ example.native }}</template></p>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useId } from "vue";
import { t } from "../lib/i18n";
import type { TranslateExample } from "../lib/types";
import StreamText from "./StreamText.vue";

/** `titled`: named on screen, where other parts of the word stand around it; `stream`: the translate card types examples out as they arrive. */
defineProps<{ examples: TranslateExample[]; stream?: boolean; titled?: boolean }>();
const labelId = useId();
</script>
