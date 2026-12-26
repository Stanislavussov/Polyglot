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
      <button v-if="problem === 'web.common.error'" type="button" class="btn-secondary mt-3" @click="screen.load">{{ t("web.common.retry") }}</button>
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
        <template v-if="earned.length">
          <h3 class="mb-3 mt-6 text-xl font-bold">{{ t("web.rewards.title") }}</h3>
          <RewardShelf :rewards="earned" :earned="card.progress.rewards" />
        </template>
      </div>

      <DictionaryInvitations :waiting="invitations" />

      <div class="card mt-4">
        <div class="flex min-h-11 items-center justify-between gap-3">
          <h2 ref="dictionariesTitle" tabindex="-1" class="min-w-0 text-xl font-bold outline-none">{{ t("web.shared.dictionaries") }}</h2>
          <ActionMenu v-if="card.dictionaries.length" :actions="[another]" />
        </div>
        <ul v-if="card.dictionaries.length" class="mt-1">
          <li v-for="dictionary in card.dictionaries" :key="dictionary.id">
            <a :href="`/dictionary/?dict=${dictionary.id}`" class="state-layer -mx-2 flex min-h-12 items-center gap-3 rounded-2xl px-2 py-2 text-base font-semibold">
              <span v-if="dictionary.icon" aria-hidden="true">{{ dictionary.icon }}</span>
              <span class="min-w-0 flex-1 break-words">
                {{ dictionary.name }}
                <span v-if="!dictionary.joined" class="block text-sm font-normal text-ink-muted">{{ t("web.shared.invited") }}</span>
              </span>
              <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
            </a>
          </li>
        </ul>
        <!-- One is enough for most pairs: once there is one, the next is made from the menu above. -->
        <template v-else>
          <p class="mt-2 text-base text-ink-muted">{{ t("web.shared.none") }}</p>
          <button type="button" class="btn-secondary mt-4 max-w-full whitespace-normal text-center max-sm:w-full" @click="creating = true">
            <Plus class="size-5 shrink-0" aria-hidden="true" />{{ t("web.shared.create") }}
          </button>
        </template>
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
              <!-- No word emoji: beside the monster and the reaction it was a third picture in the row. -->
              <p class="text-base font-semibold" :lang="word.sourceLang">{{ word.original }}</p>
              <p v-if="word.meanings.length" class="text-sm text-ink-muted">{{ word.meanings.map(({ text }) => text).join(", ") }}</p>
            </div>
            <span v-if="word.reaction" class="shrink-0 text-2xl leading-none">{{ word.reaction }}</span>
          </li>
        </ul>
        <p v-else class="mt-2 text-base text-ink-muted">{{ t("web.friends.noWords") }}</p>
        <div class="mt-4 flex flex-wrap gap-2 max-sm:[&>*]:flex-auto">
          <a :href="chooseWordUrl(friend.id)" class="btn-primary">
            <Send class="size-5" aria-hidden="true" />{{ t("web.friends.sendWord") }}
          </a>
          <a v-if="words.length" :href="`/friends/words/?with=${friend.id}`" class="btn-secondary">{{ t("web.friends.allWords") }}</a>
        </div>
      </div>
      <SharedDictionarySheet :open="creating" :friend="friend" @close="creating = false" @created="created" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { LEARNER_REWARDS, TEAM_REWARDS } from "@polyglot/core/rewards";
import { ChevronRight, Plus, Send } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { createFriendPage } from "../client/friend";
import { chooseWordUrl } from "../lib/send-to-friend";
import type { BarAction } from "../vue/action-bar";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import ActionMenu from "./ActionMenu.vue";
import BackLink from "./BackLink.vue";
import DictionaryInvitations from "./DictionaryInvitations.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import RewardShelf from "./RewardShelf.vue";
import SharedDictionarySheet from "./SharedDictionarySheet.vue";

const STATS = {
  words: "web.progress.stat.words",
  mature: "web.progress.stat.mature",
  activeDays: "web.progress.stat.active",
} as const;

const screen = useScreen(createFriendPage, Number(new URLSearchParams(window.location.search).get("with")));
const { friend, card, words, invitations, problem } = fieldsOf(screen);
const { senderOf } = screen;
const earned = computed(() =>
  [...LEARNER_REWARDS, ...TEAM_REWARDS].filter(({ id }) => card.value?.progress?.rewards.includes(id)),
);
const creating = ref(false);
const dictionariesTitle = ref<HTMLElement | null>(null);

const another: BarAction = {
  key: "create",
  label: t("web.shared.create"),
  icon: Plus,
  onSelect: () => {
    creating.value = true;
  },
};

async function created(): Promise<void> {
  creating.value = false;
  await screen.created();
  // The first dictionary takes the button away: focus goes to the list that replaced it.
  await nextTick();
  dictionariesTitle.value?.focus();
}

onMounted(screen.load);
</script>
