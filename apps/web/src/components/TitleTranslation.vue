<template>
  <div>
    <p v-if="shown && translation" class="text-base text-ink-muted [overflow-wrap:anywhere]" role="status">{{ translation }}</p>
    <p v-else-if="failed" class="text-sm text-danger" role="alert">{{ t("web.learn.videos.title.failed") }}</p>
    <button type="button" class="filter-reset -ml-3 gap-2" :aria-label="`${label}: ${title}`" :aria-disabled="busy" @click="toggle">
      <Loader2 v-if="busy" class="size-4 animate-spin" aria-hidden="true" />
      <Languages v-else class="size-4" aria-hidden="true" />{{ label }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { Languages, Loader2 } from "lucide-vue-next";
import { computed } from "vue";
import { createTitleTranslation } from "../client/title-translation";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";

const { title } = defineProps<{ title: string }>();

const titleTranslation = useScreen(createTitleTranslation, title);
const { translation, shown, busy, failed } = fieldsOf(titleTranslation);
const { toggle } = titleTranslation;
const label = computed(() => t(shown.value ? "web.learn.videos.title.hide" : "web.learn.videos.title.translate"));
</script>
