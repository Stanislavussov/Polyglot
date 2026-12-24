<template>
  <!-- The learner's own words to pick one from: newest first, or whatever the search finds. -->
  <BottomSheet :open="open" panel-class="h-[85dvh] sm:h-[75dvh]" @close="emit('close')">
    <template #title>{{ t("web.friends.sendWord") }}</template>
    <label for="send-word-search" class="text-base font-medium">{{ t("web.friends.findWord") }}</label>
    <input id="send-word-search" v-model="query" type="search" class="field mt-2" maxlength="100" autocomplete="off" />
    <p v-if="failed" role="alert" class="mt-4 text-sm text-danger">{{ t("web.common.error") }}</p>
    <p v-else-if="items?.length === 0" class="mt-4 text-base text-ink-muted">
      {{ t(query.trim() ? "web.dictionary.emptyFiltered" : "web.dictionary.empty") }}
    </p>
    <ul v-else class="mt-2">
      <li v-for="item in items ?? []" :key="item.id">
        <button
          type="button"
          class="state-layer flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left"
          :disabled="busy"
          @click="send(item)"
        >
          <span class="min-w-0 flex-1">
            <span class="block break-words text-base font-semibold" :lang="item.sourceLang"><span v-if="item.emoji" class="mr-2" aria-hidden="true">{{ item.emoji }}</span>{{ item.original }}</span>
            <span class="block truncate text-sm text-ink-muted">{{ item.translations.map(({ text }) => text).join(", ") }}</span>
          </span>
          <Send class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Send } from "lucide-vue-next";
import { onBeforeUnmount, ref, watch } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { sendFailure } from "../lib/send-failure";
import { toast } from "../lib/toast";
import type { DictionaryItem, HistoryWord } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";

const props = defineProps<{ open: boolean; friendId: number }>();
const emit = defineEmits<{ close: []; sent: [word: HistoryWord] }>();

const SEARCH_DEBOUNCE_MS = 300;
const query = ref("");
const items = ref<DictionaryItem[] | null>(null);
const failed = ref(false);
const busy = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
// A slow answer to an older search must not replace a newer one.
let latest = 0;

async function load(): Promise<void> {
  const request = ++latest;
  try {
    const page = await api.dictionary({ q: query.value.trim(), sort: "recent", page: 1, type: "", difficulty: "", review: "" });
    if (request !== latest) return;
    items.value = page.items;
    failed.value = false;
  } catch {
    if (request === latest) failed.value = true;
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    query.value = "";
    void load();
  },
);
watch(query, () => {
  clearTimeout(timer);
  if (props.open) timer = setTimeout(load, SEARCH_DEBOUNCE_MS);
});
onBeforeUnmount(() => clearTimeout(timer));

async function send(item: DictionaryItem): Promise<void> {
  busy.value = true;
  try {
    emit("sent", await api.sendWord(props.friendId, { entryId: item.id }));
  } catch (error) {
    toast(t(sendFailure(error)));
  } finally {
    busy.value = false;
  }
}
</script>
