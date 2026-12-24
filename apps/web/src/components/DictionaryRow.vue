<template>
  <li v-if="removed" class="card !p-4">
    <div class="flex flex-wrap items-center justify-between gap-3 text-sm" role="status">
      <span class="min-w-0 text-ink-muted">{{ t("web.dictionary.removed", { word: item.original }) }}</span>
      <button type="button" class="btn-secondary" :disabled="busy" @click="emit('undo')">
        <Undo2 class="size-4" aria-hidden="true" />{{ t("web.dictionary.undo") }}
      </button>
    </div>
  </li>

  <WordCard v-else as="li" padding="md">
    <div class="flex items-center gap-2">
      <LangBadge :code="item.sourceLang" />
      <!-- Sound sits by the language: you want to hear the word while reading it. -->
      <SpeakButton
        v-if="item.speakLangs.includes(item.sourceLang)"
        :entry-id="item.id"
        :lang="item.sourceLang"
        :text="item.original"
        :access="audio"
        @locked="showPlansFor"
        @notice="(key) => emit('notice', key)"
      />
    </div>
    <WordHeadline class="pt-2" :size="headlineSizeFor(item.original)" :text="item.original" :emoji="item.emoji" />

    <template #body>
      <hr class="border-line" />
      <TranslationLines :lines="ordered" />
    </template>

    <!-- Right-handed thumb zone. Tonal, not filled: a filled button on every row made a wall of blue. -->
    <template #footer>
      <!-- Picking a word for a friend: only what that needs, with Send where the thumb is. -->
      <div v-if="choosing" class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" class="btn-card" @click="emit('details')">
          <BookOpen class="size-4" aria-hidden="true" />{{ t("web.dictionary.open") }}
        </button>
        <button type="button" class="btn-card" :aria-disabled="busy" :aria-label="`${t('web.friends.send')}: ${item.original}`" @click="emit('send')">
          <Send class="size-4" aria-hidden="true" />{{ t("web.friends.send") }}
        </button>
      </div>
      <div v-else class="flex items-center gap-2">
        <ActionRow :actions="actions" />
        <!-- Without its icon on the narrowest phones, so four actions and Open still share one line at 360px. -->
        <button type="button" class="btn-card shrink-0" @click="emit('details')">
          <BookOpen class="size-4 max-[379px]:hidden" aria-hidden="true" />{{ t("web.dictionary.open") }}
        </button>
      </div>
    </template>
  </WordCard>
</template>

<script setup lang="ts">
import { BookOpen, Copy, FolderInput, FolderPlus, Send, Trash2, Undo2 } from "lucide-vue-next";
import { computed } from "vue";
import type { BarAction } from "../lib/action-bar";
import { splitNative } from "../lib/card-order";
import { t } from "../lib/i18n";
import { settings } from "../lib/settings-store";
import { shareWord } from "../lib/share-word";
import type { AudioAccess, Dictionary, DictionaryItem } from "../lib/types";
import { headlineSizeFor } from "../lib/word-card";
import ActionRow from "./ActionRow.vue";
import LangBadge from "./LangBadge.vue";
import { showPlansFor } from "../lib/paid-features";
import SpeakButton from "./SpeakButton.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordCard from "./word/WordCard.vue";
import WordHeadline from "./word/WordHeadline.vue";

const props = defineProps<{
  item: DictionaryItem;
  removed: boolean;
  busy: boolean;
  others: Dictionary[];
  audio: AudioAccess;
  /** The dictionary is open to pick a word for a friend. */
  choosing: boolean;
}>();
const emit = defineEmits<{ details: []; remove: []; undo: []; copy: []; place: [to: number, move: boolean]; notice: [key: string]; send: [] }>();

const ordered = computed(() => {
  const { native, others } = splitNative(props.item.translations, settings.value?.nativeLang);
  return native ? [native, ...others] : others;
});

// Etymology and the mentor stay behind Open: on a long list every extra button on every row was noise.
// Remove comes first, the furthest from Open, so a thumb reaching for Open never deletes a word.
// The rarest is last: a row too narrow for all folds from the end.
const actions = computed<BarAction[]>(() => [
  { key: "remove", label: t("web.dictionary.remove"), icon: Trash2, danger: true, onSelect: () => emit("remove") },
  {
    key: "share",
    label: t("web.friends.share"),
    icon: Send,
    onSelect: () => shareWord(props.item.original, { entryId: props.item.id }),
  },
  {
    key: "copy",
    label: t("web.dictionary.copy"),
    icon: Copy,
    onSelect: () => emit("copy"),
  },
  ...(props.others.length > 0
    ? [
        {
          key: "place",
          label: t("web.dictionaries.toOther"),
          icon: FolderInput,
          children: props.others.flatMap((other) => [
            { key: `add-${other.id}`, label: t("web.dictionaries.addTo", { name: other.name }), icon: FolderPlus, onSelect: () => emit("place", other.id, false) },
            { key: `move-${other.id}`, label: t("web.dictionaries.moveTo", { name: other.name }), icon: FolderInput, onSelect: () => emit("place", other.id, true) },
          ]),
        },
      ]
    : []),
]);
</script>
