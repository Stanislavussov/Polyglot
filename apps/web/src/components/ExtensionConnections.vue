<template>
  <!-- Shown only to those who connected one: nobody else has anything to decide here. -->
  <component
    :is="row ? SettingsRow : 'section'"
    v-if="items.length > 0"
    v-bind="row ? { icon: Puzzle, title: t('web.extension.title') } : { class: 'card mt-6', 'aria-labelledby': 'extension-title' }"
  >
    <div class="space-y-4">
      <h2 v-if="!row" id="extension-title" class="text-xl font-semibold">{{ t("web.extension.title") }}</h2>
      <p class="text-sm text-ink-muted">{{ t("web.extension.listHint") }}</p>
      <ul class="space-y-2">
        <li v-for="item in items" :key="item.id" class="flex min-h-11 flex-wrap items-center justify-between gap-3">
          <span class="min-w-0">
            <span class="block text-base">{{ item.browser }}</span>
            <span class="block text-sm text-ink-muted">{{ t("web.extension.lastUsed", { date: longDate(item.lastUsedAt, lang) }) }}</span>
          </span>
          <button
            type="button"
            class="btn-secondary"
            :disabled="removing === item.id"
            :aria-label="`${t('web.extension.disconnect')}: ${item.browser}`"
            @click="disconnect(item.id)"
          >
            {{ t("web.extension.disconnect") }}
          </button>
        </li>
      </ul>
      <slot />
      <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    </div>
  </component>
</template>

<script setup lang="ts">
import { ApiError } from "../lib/api-error";
import { Puzzle } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { api } from "../platform/api";
import { lang, t } from "../vue/i18n";
import { longDate } from "../lib/format";
import type { ExtensionConnection } from "../lib/types";
import SettingsRow from "./SettingsRow.vue";

// `row`: a line of the settings list; otherwise a card of its own, on the extension's page.
defineProps<{ row?: boolean }>();

const items = ref<ExtensionConnection[]>([]);
const removing = ref<number | null>(null);
const failed = ref(false);

async function disconnect(id: number): Promise<void> {
  removing.value = id;
  failed.value = false;
  try {
    await api.disconnectExtension(id);
  } catch (error) {
    // Already gone (the extension disconnected itself) is what was asked for.
    failed.value = !(error instanceof ApiError && error.status === 404);
  } finally {
    removing.value = null;
  }
  if (!failed.value) items.value = items.value.filter((item) => item.id !== id);
}

onMounted(async () => {
  // A side block: when it cannot load, the settings above it still work.
  items.value = await api.extensions().then(
    (answer) => answer.items,
    () => [],
  );
});
</script>
