<template>
  <!-- What a friend's link opens: who invites, the word it brings, and one button. A tap, not the visit itself, makes them friends.
       The height is held while the answer is on its way, so the page below does not jump. -->
  <div :class="['card mt-6 flex flex-col items-center text-center', isWordToken(token) ? 'min-h-[30rem]' : isClimbToken(token) ? 'min-h-96' : 'min-h-72']" aria-live="polite">
    <MonsterLoader v-if="busy && !answer" compact :label="t('web.common.loading')" />
    <template v-else-if="answer && answer.status !== 'expired'">
      <MonsterFigure :monster="answer.inviter.monster" :face="answer.status === 'friends' && !offered ? 'happy' : 'smile'" class="size-32" />
      <p ref="result" tabindex="-1" class="mt-4 max-w-full break-words text-xl font-semibold outline-none">{{ text }}</p>
      <div v-if="answer.word" class="mt-4 w-full max-w-md rounded-2xl bg-surface-muted p-4 text-left">
        <WordHeadline :size="headlineSizeFor(answer.word.original)" :text="answer.word.original" :emoji="answer.word.emoji" :lang="answer.word.sourceLang" />
        <TranslationLines v-if="answer.word.meanings.length" class="mt-3" :lines="answer.word.meanings" />
      </div>
      <template v-if="offered">
        <p v-if="answer.climb" class="mt-4 max-w-md text-base text-ink-muted">{{ t("web.climb.sees") }}</p>
        <p v-else-if="answer.word && answer.status === 'open'" class="mt-4 max-w-full break-words text-base text-ink-muted">
          {{ t("web.friends.takeWordHint", { name: answer.inviter.nickname }) }}
        </p>
        <button type="button" class="btn-primary mt-4" :disabled="busy" @click="ask(api.acceptFriendInvite)">
          {{ t(answer.climb ? "web.climb.join" : answer.word ? "web.friends.takeWord" : "web.friends.join") }}
        </button>
      </template>
    </template>
    <p v-else-if="answer" class="text-base">{{ t("web.friends.expired") }}</p>
    <p v-if="failed" role="alert" class="mt-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <button v-if="failed && !answer" type="button" class="btn-secondary mt-3" @click="ask(api.openFriendInvite)">{{ t("web.common.retry") }}</button>
  </div>
</template>

<script setup lang="ts">
import { isClimbToken, isWordToken } from "@polyglot/core/word-link";
import { computed, nextTick, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { replacePage } from "../lib/came-from";
import { t } from "../lib/i18n";
import type { FriendInviteAnswer } from "../lib/types";
import { headlineSizeFor } from "../lib/word-card";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";

const props = defineProps<{ token: string }>();
const emit = defineEmits<{ joined: [] }>();

const answer = ref<FriendInviteAnswer | null>(null);
const busy = ref(true);
const failed = ref(false);
let leaving = false;
const result = ref<HTMLElement | null>(null);

/** A word or a climb waits even for someone who is a friend already. */
const offered = computed(() => {
  if (answer.value?.status === "open") return true;
  return answer.value?.status === "friends" && (answer.value.word !== null || (answer.value.climb && answer.value.climbs === undefined));
});

const text = computed(() => {
  if (!answer.value || answer.value.status === "expired") return "";
  if (answer.value.status === "own") return t("web.friends.ownLink");
  const name = answer.value.inviter.nickname;
  if (answer.value.word) return t("web.friends.wordFrom", { name });
  if (answer.value.status === "friends" && answer.value.climbs === false) return t("web.climb.full");
  if (answer.value.climb) return t("web.climb.from", { name });
  return t(answer.value.status === "friends" ? "web.friends.nowFriends" : "web.friends.from", { name });
});

async function ask(request: (token: string) => Promise<FriendInviteAnswer>): Promise<void> {
  const joining = request === api.acceptFriendInvite;
  busy.value = true;
  failed.value = false;
  try {
    const next = await request(props.token);
    if (joining && next.status === "friends" && next.word) {
      // The word is in the history with this friend, where it can be saved and answered. Back does not return to the link.
      leaving = true;
      replacePage(`/friends/words/?with=${next.friendId}`);
      return;
    }
    if (joining && next.status === "friends" && next.climbs) {
      leaving = true;
      replacePage("/path/");
      return;
    }
    answer.value = next;
    if (!joining) return;
    emit("joined");
    // The pressed button is gone: focus goes to what replaced it.
    await nextTick();
    result.value?.focus();
  } catch {
    failed.value = true;
  } finally {
    busy.value = leaving;
  }
}

onMounted(() => void ask(api.openFriendInvite));
</script>
