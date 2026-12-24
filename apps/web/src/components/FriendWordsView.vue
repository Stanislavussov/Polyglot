<template>
  <!-- One friend: every word the two sent each other, oldest on top as in any chat, and the button for the next one. -->
  <section class="flex flex-1 flex-col">
    <BackLink href="/friends/" :label="t('web.friends.title')" />
    <div class="mt-2 flex min-h-12 items-center gap-3">
      <!-- Here too: a friend who sent nothing yet has no monster below. -->
      <button v-if="friend" type="button" class="state-layer shrink-0 rounded-full bg-surface p-1.5" :aria-label="friend.nickname" aria-haspopup="dialog" @click="meeting = true">
        <MonsterFigure :monster="friend.monster" class="size-9" />
      </button>
      <h1 class="page-title min-w-0 break-words">{{ friend?.nickname ?? t("web.friends.title") }}</h1>
    </div>

    <div v-if="problem" class="card mt-6">
      <p role="alert" class="text-base">{{ t(problem) }}</p>
      <button v-if="problem === 'web.common.error'" type="button" class="btn-secondary mt-3" @click="retry">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else-if="!friend || !myself" :label="t('web.common.loading')" />
    <template v-else>
      <button v-if="more" type="button" class="btn-secondary mx-auto mt-6" :disabled="loadingEarlier" @click="loadEarlier">
        {{ t("web.friends.earlier") }}
      </button>
      <p v-if="words.length === 0" class="mt-6 text-base text-ink-muted">{{ t("web.friends.noWords") }}</p>
      <ol v-else class="mt-6 space-y-4" aria-live="polite" aria-relevant="additions">
        <template v-for="(word, index) in words" :key="word.id">
          <li v-if="startsDay(index)" class="py-2 text-center text-sm text-ink-muted">{{ dayOf(word) }}</li>
          <SharedWordBubble
            :word="word"
            :sender="word.mine ? myself : friend"
            :reader="word.mine ? friend : myself"
            :starts-run="startsDay(index) || word.mine !== words[index - 1]?.mine"
            :saving="savingId === word.id"
            @react="(reaction) => react(word, reaction)"
            @save="save(word)"
            @meet="meeting = true"
          />
        </template>
      </ol>
      <!-- Within the thumb's reach however long the history is. -->
      <div class="sticky bottom-[calc(var(--dock-h)+1rem)] mt-auto flex flex-wrap justify-center gap-2 pt-6">
        <button v-if="below" type="button" class="btn-secondary shadow-level2" @click="toLatest">
          <ArrowDown class="size-5" aria-hidden="true" />{{ t("web.friends.newWords", { n: below }) }}
        </button>
        <button type="button" class="btn-primary shadow-level2" @click="choosing = true">
          <Send class="size-5" aria-hidden="true" />{{ t("web.friends.sendWord") }}
        </button>
      </div>
      <SendWordSheet :open="choosing" :friend-id="friend.id" @close="choosing = false" @sent="added" />
      <FriendSheet :open="meeting" :friend="friend" @close="meeting = false" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { ArrowDown, Send } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { longDate } from "../lib/long-date";
import { loadMe, me } from "../lib/me-store";
import { oneAtATime } from "../lib/one-at-a-time";
import { useFriendNews } from "../lib/friend-news";
import { toast } from "../lib/toast";
import type { Friend, HistoryWord } from "../lib/types";
import BackLink from "./BackLink.vue";
import FriendSheet from "./FriendSheet.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SendWordSheet from "./SendWordSheet.vue";
import SharedWordBubble from "./SharedWordBubble.vue";

const friendId = Number(new URLSearchParams(window.location.search).get("with"));

const NEAR_END_PX = 160;

const friend = ref<Friend | null>(null);
/** Oldest first. */
const words = ref<HistoryWord[]>([]);
const more = ref(false);
/** New words under the part being read. */
const below = ref(0);
const problem = ref<string | null>(null);
const loadingEarlier = ref(false);
const choosing = ref(false);
const meeting = ref(false);
const savingId = ref<number | null>(null);
const myself = computed(() => me.value?.profile ?? null);

const dayOf = (word: HistoryWord | undefined): string => (word ? longDate(word.createdAt) : "");

const startsDay = (index: number): boolean => index === 0 || dayOf(words.value[index]) !== dayOf(words.value[index - 1]);

/** Whether the newest word is on the screen, or almost. */
const atEnd = (): boolean =>
  window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - NEAR_END_PX;

async function toLatest(): Promise<void> {
  below.value = 0;
  await nextTick();
  window.scrollTo({ top: document.documentElement.scrollHeight });
}

const load = oneAtATime(async () => {
  try {
    const [history] = await Promise.all([api.friendWords(friendId), loadMe()]);
    const newest = words.value.at(-1)?.id;
    const latest = [...history.words].reverse();
    const first = latest[0]?.id ?? 0;
    // Coming back to the tab brings the newest page again: what was loaded above it stays.
    // Unless more came in meanwhile than one page holds: then the history starts anew, without a hole in it.
    const reading = friend.value !== null && !atEnd();
    const joined = words.value.some((word) => word.id >= first);
    const earlier = joined ? words.value.filter((word) => word.id < first) : [];
    if (earlier.length === 0) more.value = history.more;
    words.value = [...earlier, ...latest];
    friend.value = history.friend;
    problem.value = null;
    if (words.value.at(-1)?.id !== newest) {
      // Someone reading further up stays there; the button tells them.
      if (reading) below.value += words.value.filter((word) => !word.mine && word.id > (newest ?? 0)).length;
      else await toLatest();
    }
    const { newWords } = await api.seenWords(friendId);
    if (me.value) me.value = { ...me.value, newWords };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) problem.value = "web.friends.gone";
    // A failed refresh leaves the history that is already on the screen.
    else if (!friend.value) problem.value = "web.common.error";
  }
});

function retry(): void {
  problem.value = null;
  void load();
}

async function loadEarlier(): Promise<void> {
  loadingEarlier.value = true;
  try {
    const history = await api.friendWords(friendId, words.value[0]?.id);
    const height = document.documentElement.scrollHeight;
    words.value = [...history.words.reverse(), ...words.value];
    more.value = history.more;
    await nextTick();
    // The words above push the page down; the ones being read stay where they were.
    window.scrollBy({ top: document.documentElement.scrollHeight - height });
  } catch {
    toast(t("web.common.error"));
  } finally {
    loadingEarlier.value = false;
  }
}

function added(word: HistoryWord): void {
  // A refresh may have brought it already.
  if (!words.value.some(({ id }) => id === word.id)) words.value = [...words.value, word];
  choosing.value = false;
  void toLatest();
}

function update(id: number, patch: Partial<HistoryWord>): void {
  words.value = words.value.map((word) => (word.id === id ? { ...word, ...patch } : word));
}

async function react(word: HistoryWord, reaction: string | null): Promise<void> {
  update(word.id, { reaction });
  try {
    await api.reactToWord(friendId, word.id, reaction);
  } catch {
    update(word.id, { reaction: word.reaction });
    toast(t("web.common.error"));
  }
}

async function save(word: HistoryWord): Promise<void> {
  savingId.value = word.id;
  try {
    await api.saveFriendWord(friendId, word.id);
    update(word.id, { saved: true });
  } catch {
    toast(t("web.common.error"));
  } finally {
    savingId.value = null;
  }
}

useFriendNews(() => void load());
const onScroll = (): void => {
  if (below.value && atEnd()) below.value = 0;
};
onMounted(() => {
  void load();
  window.addEventListener("scroll", onScroll, { passive: true });
});
onBeforeUnmount(() => window.removeEventListener("scroll", onScroll));
</script>
