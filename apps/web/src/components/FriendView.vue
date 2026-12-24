<template>
  <!-- A friend up close: how they are doing if they show it, the dictionaries kept together, and the latest words. -->
  <section>
    <BackLink href="/friends/" :label="t('web.friends.title')" />
    <div class="mt-2 flex min-h-20 items-center gap-4">
      <!-- Its place is kept, so the name does not move when the monster comes. -->
      <span class="grid size-20 shrink-0 place-items-center rounded-full bg-surface"><MonsterFigure v-if="friend" :monster="friend.monster" face="smile" class="size-14" /></span>
      <h1 class="page-title min-w-0 break-words">{{ friend?.nickname ?? t("web.friends.profile") }}</h1>
    </div>

    <div v-if="problem" class="card mt-6">
      <p role="alert" class="text-base">{{ t(problem) }}</p>
      <button v-if="problem === 'web.common.error'" type="button" class="btn-secondary mt-3" @click="load">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else-if="!friend || !card" :label="t('web.common.loading')" />
    <template v-else>
      <div v-if="card.progress" class="card mt-6">
        <h2 class="text-xl font-bold">{{ t("web.friends.progress") }}</h2>
        <!-- Lines on a phone: three narrow columns broke every caption into pieces. -->
        <dl class="mt-3 grid gap-3 sm:grid-cols-3">
          <div v-for="(label, stat) in STATS" :key="stat" class="flex min-w-0 items-baseline justify-between gap-4 sm:flex-col-reverse sm:justify-end sm:gap-0">
            <dt class="min-w-0 text-base text-ink-muted">{{ t(label) }}</dt>
            <dd class="shrink-0 whitespace-nowrap text-2xl font-bold">{{ card.progress[stat] }}</dd>
          </div>
        </dl>
      </div>

      <div class="card mt-4">
        <h2 class="text-xl font-bold">{{ t("web.shared.dictionaries") }}</h2>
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
      </div>

      <div class="card mt-4">
        <h2 class="text-xl font-bold">{{ t("web.friends.betweenYou") }}</h2>
        <ul v-if="words.length" class="mt-1 divide-y divide-line">
          <li v-for="word in words" :key="word.id" class="flex items-center gap-3 py-3">
            <template v-if="senderOf(word)">
              <span class="grid size-10 shrink-0 place-items-center self-start rounded-full bg-surface-muted"><MonsterFigure :monster="senderOf(word)!.monster" class="size-7" /></span>
              <span class="sr-only">{{ senderOf(word)!.nickname }}</span>
            </template>
            <div class="min-w-0 flex-1 break-words">
              <p class="text-base font-semibold" :lang="word.sourceLang">
                <span v-if="word.emoji" class="mr-2" aria-hidden="true">{{ word.emoji }}</span>{{ word.original }}
              </p>
              <p v-if="word.meanings.length" class="text-sm text-ink-muted">{{ word.meanings.map(({ text }) => text).join(", ") }}</p>
            </div>
            <span v-if="word.reaction" class="shrink-0 text-2xl leading-none">{{ word.reaction }}</span>
          </li>
        </ul>
        <p v-else class="mt-2 text-base text-ink-muted">{{ t("web.friends.noWords") }}</p>
        <div class="mt-4 flex flex-wrap gap-2 max-sm:[&>*]:flex-auto">
          <button type="button" class="btn-primary" @click="choosing = true">
            <Send class="size-5" aria-hidden="true" />{{ t("web.friends.sendWord") }}
          </button>
          <a v-if="words.length" :href="`/friends/words/?with=${friend.id}`" class="btn-secondary">{{ t("web.friends.allWords") }}</a>
        </div>
      </div>
      <SendWordSheet :open="choosing" :friend-id="friend.id" @close="choosing = false" @sent="added" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { ChevronRight, Send } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { loadMe, me } from "../lib/me-store";
import type { Friend, FriendCard, HistoryWord, LearnerProfile } from "../lib/types";
import BackLink from "./BackLink.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SendWordSheet from "./SendWordSheet.vue";

const STATS = {
  words: "web.progress.stat.words",
  mature: "web.progress.stat.mature",
  activeDays: "web.progress.stat.active",
} as const;
const LATEST_WORDS = 3;

const friendId = Number(new URLSearchParams(window.location.search).get("with"));

const friend = ref<Friend | null>(null);
const card = ref<FriendCard | null>(null);
/** Newest first. */
const words = ref<HistoryWord[]>([]);
const problem = ref<string | null>(null);
const choosing = ref(false);

const senderOf = (word: HistoryWord): LearnerProfile | null => (word.mine ? (me.value?.profile ?? null) : friend.value);

async function load(): Promise<void> {
  problem.value = null;
  try {
    // The words are not marked as seen here: the learner has not opened them yet.
    const [shown, history] = await Promise.all([api.friendCard(friendId), api.friendWords(friendId), loadMe()]);
    card.value = shown;
    friend.value = history.friend;
    words.value = history.words.slice(0, LATEST_WORDS);
  } catch (error) {
    const gone = error instanceof ApiError && (error.status === 404 || error.status === 400);
    problem.value = gone ? "web.friends.gone" : "web.common.error";
  }
}

function added(word: HistoryWord): void {
  words.value = [word, ...words.value].slice(0, LATEST_WORDS);
  choosing.value = false;
}

onMounted(load);
</script>
