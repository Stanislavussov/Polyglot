<template>
  <!-- A friend up close: their monster, how they are doing if they show it, and the dictionaries kept together. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title><span class="break-words">{{ friend.nickname }}</span></template>
    <MonsterFigure :monster="friend.monster" face="smile" class="mx-auto size-36" />
    <!-- The height of the usual answer is kept, so the sheet does not jump when it comes. -->
    <div class="mt-4 min-h-32" :aria-busy="!card && !failed">
      <div v-if="failed">
        <p role="alert" class="text-base text-danger">{{ t("web.common.error") }}</p>
        <button type="button" class="btn-secondary mt-3" @click="load">{{ t("web.common.retry") }}</button>
      </div>
      <template v-else-if="card">
        <section v-if="card.progress" class="mb-6">
          <h3 class="text-xl font-bold">{{ t("web.friends.progress") }}</h3>
          <dl class="mt-2 grid grid-cols-3 gap-3">
            <div v-for="(label, stat) in STATS" :key="stat" class="flex min-w-0 flex-col-reverse justify-end">
              <dt class="hyphens-auto break-words text-sm text-ink-muted">{{ t(label) }}</dt>
              <dd class="text-2xl font-bold">{{ card.progress[stat] }}</dd>
            </div>
          </dl>
        </section>
        <h3 class="text-xl font-bold">{{ t("web.shared.dictionaries") }}</h3>
        <ul v-if="card.dictionaries.length" class="mt-1">
          <li v-for="dictionary in card.dictionaries" :key="dictionary.id">
            <a :href="`/dictionary/?dict=${dictionary.id}`" class="state-layer -mx-2 flex min-h-12 items-center gap-3 rounded-2xl px-2 py-2 text-base font-semibold">
              <span v-if="dictionary.icon" aria-hidden="true">{{ dictionary.icon }}</span>
              <span class="min-w-0 flex-1 break-words">{{ dictionary.name }}</span>
              <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
            </a>
          </li>
        </ul>
        <p v-else class="mt-2 text-base text-ink-muted">{{ t("web.shared.none") }}</p>
      </template>
    </div>
  </BottomSheet>
</template>

<script setup lang="ts">
import { ChevronRight } from "lucide-vue-next";
import { ref, watch } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { Friend, FriendCard } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import MonsterFigure from "./MonsterFigure.vue";

const STATS = {
  words: "web.progress.stat.words",
  mature: "web.progress.stat.mature",
  activeDays: "web.progress.stat.active",
} as const;

const props = defineProps<{ open: boolean; friend: Friend }>();
const emit = defineEmits<{ close: [] }>();

const card = ref<FriendCard | null>(null);
const failed = ref(false);

async function load(): Promise<void> {
  failed.value = false;
  try {
    card.value = await api.friendCard(props.friend.id);
  } catch {
    failed.value = true;
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) void load();
  },
);
</script>
