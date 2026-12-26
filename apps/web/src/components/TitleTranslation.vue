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
import { computed, ref } from "vue";
import { t } from "../vue/i18n";
import { learnApi } from "../platform/learn-api";

const props = defineProps<{ title: string }>();

const translation = ref<string | null>(null);
const shown = ref(false);
const busy = ref(false);
const failed = ref(false);
const label = computed(() => t(shown.value ? "web.learn.videos.title.hide" : "web.learn.videos.title.translate"));

async function toggle(): Promise<void> {
  if (busy.value) return;
  if (translation.value) {
    shown.value = !shown.value;
    return;
  }
  failed.value = false;
  busy.value = true;
  try {
    translation.value = (await learnApi.translateVideoTitle(props.title)).translation;
    shown.value = true;
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}
</script>
