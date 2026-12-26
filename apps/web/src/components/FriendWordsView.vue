<template>
  <!-- One friend: every word the two sent each other, oldest on top as in any chat, and the button for the next one. -->
  <section class="flex flex-1 flex-col">
    <BackLink href="/friends/" :label="t('web.friends.title')" />
    <div class="mt-2 flex min-h-12 flex-wrap items-center gap-3">
      <span v-if="friend" class="shrink-0 rounded-full bg-surface p-1.5"><MonsterFigure :monster="friend.monster" class="size-9" /></span>
      <h1 class="page-title min-w-0 flex-1 basis-40 break-words">{{ friend?.nickname ?? t("web.friends.title") }}</h1>
      <!-- By name: when only the monster opened the friend, nobody found it. -->
      <a v-if="friend" :href="profileHref" class="btn-secondary shrink-0">{{ t("web.friends.profile") }}</a>
    </div>

    <div v-if="problem" class="card mt-6">
      <p role="alert" class="text-base">{{ t(problem) }}</p>
      <button v-if="problem === 'web.common.error'" type="button" class="btn-secondary mt-3" @click="screen.retry">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else-if="!friend || !myself" :label="t('web.common.loading')" />
    <template v-else>
      <button v-if="more" type="button" class="btn-secondary mx-auto mt-6" :disabled="loadingEarlier" @click="screen.loadEarlier">
        {{ t("web.friends.earlier") }}
      </button>
      <p v-if="words.length === 0" class="mt-6 text-base text-ink-muted">{{ t("web.friends.noWords") }}</p>
      <ol v-else class="mt-6 space-y-4" aria-live="polite" aria-relevant="additions">
        <template v-for="(word, index) in words" :key="word.id">
          <li v-if="startsDay(index)" class="py-2 text-center text-sm text-ink-muted">{{ dayOf(word) }}</li>
          <SharedWordBubble
            :id="`word-${word.id}`"
            tabindex="-1"
            class="rounded-3xl outline-offset-8 focus:outline-2 focus:outline-ring"
            :word="word"
            :sender="word.mine ? myself : friend"
            :reader="word.mine ? friend : myself"
            :starts-run="startsDay(index) || word.mine !== words[index - 1]?.mine"
            :saving="savingId === word.id"
            :sender-href="word.mine ? undefined : profileHref"
            @react="(reaction) => screen.react(word, reaction)"
            @save="screen.save(word)"
          />
        </template>
      </ol>
      <!-- Within the thumb's reach however long the history is. -->
      <div class="sticky bottom-[calc(var(--dock-h)+1rem)] mt-auto flex flex-wrap justify-center gap-2 pt-6">
        <button v-if="below" type="button" class="btn-secondary shadow-level2" @click="screen.toLatest">
          <ArrowDown class="size-5" aria-hidden="true" />{{ t("web.friends.newWords", { n: below }) }}
        </button>
        <a :href="chooseWordUrl(friend.id)" class="btn-primary shadow-level2">
          <Send class="size-5" aria-hidden="true" />{{ t("web.friends.sendWord") }}
        </a>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ArrowDown, Send } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted } from "vue";
import { createFriendWords, type HistoryView } from "../client/friend";
import { chooseWordUrl } from "../lib/send-to-friend";
import { t } from "../vue/i18n";
import { me } from "../vue/me";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import SharedWordBubble from "./SharedWordBubble.vue";

const asked = new URLSearchParams(window.location.search);
const friendId = Number(asked.get("with"));
const profileHref = `/friends/profile/?with=${friendId}`;

const NEAR_END_PX = 160;

const view: HistoryView = {
  atEnd: () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - NEAR_END_PX,
  async toEnd() {
    await nextTick();
    window.scrollTo({ top: document.documentElement.scrollHeight });
  },
  async toWord(id) {
    await nextTick();
    const bubble = document.getElementById(`word-${id}`);
    bubble?.scrollIntoView({ block: "center" });
    bubble?.focus({ preventScroll: true });
    return bubble !== null;
  },
  async addAbove(add) {
    const height = document.documentElement.scrollHeight;
    add();
    await nextTick();
    // The words above push the page down.
    window.scrollBy({ top: document.documentElement.scrollHeight - height });
  },
};

const screen = useScreen(createFriendWords, { friendId, askedWord: Number(asked.get("word")), view });
const { friend, words, more, below, problem, loadingEarlier, savingId } = fieldsOf(screen);
const { dayOf, startsDay } = screen;
const myself = computed(() => me.value?.profile ?? null);

onMounted(() => {
  void screen.load();
  window.addEventListener("scroll", screen.moved, { passive: true });
});
onBeforeUnmount(() => window.removeEventListener("scroll", screen.moved));
</script>
