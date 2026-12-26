<template>
  <BottomSheet :open="wordToShare !== null" @close="wordToShare = null">
    <template #title>{{ t("web.friends.shareTitle", { word: text }) }}</template>
    <p v-if="failed" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
    <MonsterLoader v-else-if="!friends" :label="t('web.common.loading')" />
    <!-- Nobody to pick yet, or someone new: the link brings the word and makes them friends. -->
    <template v-else-if="byLink">
      <p ref="linkText" tabindex="-1" class="text-base outline-none">{{ t("web.friends.wordLinkText") }}</p>
      <ShareLinks class="mt-4" :link="link" :message="message" :failed="linkFailed" />
      <a v-if="friends.length === 0" href="/friends/" class="mt-2 inline-flex min-h-11 items-center text-base text-primary underline underline-offset-4">
        {{ t("web.friends.byNickname") }}
      </a>
    </template>
    <template v-else>
      <ul>
        <PersonRow v-for="friend in friends" :key="friend.id" :nickname="friend.nickname" :monster="friend.monster">
          <!-- Still focusable once sent: a disabled button would drop the keyboard back to the top of the page. -->
          <button
            type="button"
            class="btn-secondary min-w-36"
            :aria-disabled="sent.has(friend.id) || busy"
            :aria-label="`${t(sent.has(friend.id) ? 'web.friends.sent' : 'web.friends.send')}: ${friend.nickname}`"
            @click="send(friend.id)"
          >
            <component :is="sent.has(friend.id) ? Check : Send" class="size-5" aria-hidden="true" />
            {{ t(sent.has(friend.id) ? "web.friends.sent" : "web.friends.send") }}
          </button>
        </PersonRow>
      </ul>
      <button type="button" class="btn-secondary mt-4" @click="toLink">
        <Link2 class="size-5" aria-hidden="true" />{{ t("web.friends.byLink") }}
      </button>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Check, Link2, Send } from "lucide-vue-next";
import { nextTick, ref, watch } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { inviteLink } from "../lib/invite-link";
import { sendFailure } from "../lib/send-failure";
import { wordToShare } from "../lib/share-word";
import { toast } from "../vue/toast";
import type { Friend } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";
import ShareLinks from "./ShareLinks.vue";

// Kept after closing: the title must not empty while the sheet slides away.
const text = ref("");
const friends = ref<Friend[] | null>(null);
const failed = ref(false);
const busy = ref(false);
const sent = ref(new Set<number>());
const byLink = ref(false);
const link = ref<string | null>(null);
const linkFailed = ref<string | null>(null);
const message = ref("");
const linkText = ref<HTMLElement | null>(null);

watch(wordToShare, async (target) => {
  if (!target) return;
  text.value = target.text;
  friends.value = null;
  failed.value = false;
  sent.value = new Set();
  byLink.value = false;
  try {
    const people = (await api.friends()).items.filter((person) => person.state === "friend");
    // Closed, or opened for another word, while the answer was on its way.
    if (wordToShare.value !== target) return;
    friends.value = people;
  } catch {
    if (wordToShare.value === target) failed.value = true;
    return;
  }
  if (friends.value.length === 0) await makeLink();
});

// Made before a button is pressed: Safari opens the share sheet only straight from the tap, not after a request.
async function makeLink(): Promise<void> {
  const target = wordToShare.value;
  if (!target) return;
  byLink.value = true;
  link.value = null;
  linkFailed.value = null;
  try {
    const { token, word } = await api.wordLink(target.word);
    if (wordToShare.value !== target) return;
    // With its meaning, so the message is worth reading before the link is opened.
    const shown = word.meanings[0] ? `${word.original} – ${word.meanings[0].text}` : word.original;
    message.value = t("web.friends.wordMessage", { word: shown });
    link.value = inviteLink(window.location.origin, token);
  } catch (error) {
    if (wordToShare.value === target) linkFailed.value = sendFailure(error);
  }
}

async function toLink(): Promise<void> {
  void makeLink();
  // The pressed button is gone: focus goes to what replaced it.
  await nextTick();
  linkText.value?.focus();
}

async function send(friendId: number): Promise<void> {
  const target = wordToShare.value;
  if (!target || busy.value || sent.value.has(friendId)) return;
  busy.value = true;
  try {
    await api.sendWord(friendId, target.word);
    sent.value = new Set([...sent.value, friendId]);
  } catch (error) {
    toast(t(sendFailure(error)));
  } finally {
    busy.value = false;
  }
}
</script>
