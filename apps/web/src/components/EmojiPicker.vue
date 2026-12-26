<template>
  <!-- One height whatever is found, less only where the screen has less: the popover must not jump while searching.
       With the popover's p-3 it is EMOJI_POPOVER_HEIGHT; the 3.5rem are that padding and the screen's margins. -->
  <div
    class="flex h-[min(448px,calc(var(--reka-popover-content-available-height)-1.5rem))] w-[min(22rem,calc(100vw-3.5rem))] flex-col gap-3"
  >
    <div class="flex shrink-0 items-center gap-2">
      <div class="relative min-w-0 flex-1">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input v-model="query" type="search" class="field min-h-10 pl-9 text-sm" :placeholder="t('web.dictionaries.iconSearch')" :aria-label="t('web.dictionaries.iconSearch')" />
      </div>
      <button v-if="modelValue" type="button" class="btn-secondary min-h-10 !px-3 text-sm" @click="emit('update:modelValue', null)">
        {{ t("web.dictionaries.iconRemove") }}
      </button>
    </div>
    <nav class="flex shrink-0 border-b border-line pb-1 [@media(max-height:500px)]:hidden">
      <button
        v-for="group in groups"
        :key="group.key"
        type="button"
        class="grid h-11 min-w-0 flex-1 place-items-center rounded-lg text-xl hover:bg-surface-muted"
        :title="groupLabel(group.key)"
        :aria-label="groupLabel(group.key)"
        @click="jump(group.key)"
      >
        {{ group.emoji[0] }}
      </button>
    </nav>
    <div ref="scroller" class="relative min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
      <section v-for="group in shown" :key="group.key" :data-group="group.key">
        <h4 class="mb-1 text-sm text-ink-muted">{{ groupLabel(group.key) }}</h4>
        <div class="grid grid-cols-8 gap-1">
          <button
            v-for="emoji in group.emoji"
            :key="emoji"
            type="button"
            :class="[
              'grid aspect-square place-items-center rounded-lg text-2xl transition-colors hover:bg-surface-muted',
              emoji === modelValue && 'bg-primary-soft',
            ]"
            :title="emojiName(emoji, words)"
            :aria-label="emojiName(emoji, words)"
            :aria-pressed="emoji === modelValue"
            @click="emit('update:modelValue', emoji)"
          >
            {{ emoji }}
          </button>
        </div>
      </section>
      <p v-if="wordsReady && shown.length === 0" role="status" class="py-6 text-center text-sm text-ink-muted">
        {{ t("web.dictionaries.iconNone") }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Search } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, shallowRef } from "vue";
import { EMOJI_GROUPS, type EmojiWords, emojiName, loadEmojiWords, STUDY_GROUP, searchEmoji } from "../lib/emoji-set";
import { lang, t } from "../vue/i18n";

/** `study`: the picks that suit a list of words open the picker. */
const props = defineProps<{ modelValue: string | null; study?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [icon: string | null] }>();

const groups = props.study ? [STUDY_GROUP, ...EMOJI_GROUPS] : EMOJI_GROUPS;
const query = ref("");
const scroller = ref<HTMLElement | null>(null);
const words = shallowRef<EmojiWords[]>([]);
const wordsReady = ref(false);

onMounted(async () => {
  words.value = await loadEmojiWords(lang.value);
  wordsReady.value = true;
});

const groupLabel = (key: string): string => t(`web.dictionaries.iconGroup.${key}`);

async function jump(key: string): Promise<void> {
  query.value = "";
  await nextTick();
  const section = scroller.value?.querySelector<HTMLElement>(`[data-group="${key}"]`);
  if (!scroller.value || !section) return;
  // At once: a smooth ride past a thousand emoji takes seconds on a phone.
  scroller.value.scrollTo({ top: section.offsetTop });
  // By keyboard the groups are the only way past hundreds of Tab stops.
  section.querySelector("button")?.focus({ preventScroll: true });
}

const shown = computed(() => (query.value.trim() ? searchEmoji(groups, words.value, query.value, groupLabel) : groups));
</script>
