<template>
  <BottomSheet :open="wordToShare !== null" @close="wordToShare = null">
    <template #title>{{ t("web.friends.shareTitle", { word: text }) }}</template>
    <p v-if="failed" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
    <MonsterLoader v-else-if="!friends" :label="t('web.common.loading')" />
    <template v-else-if="friends.length === 0">
      <p class="text-base">{{ t("web.friends.noFriends") }}</p>
      <a href="/friends/" class="btn-primary mt-4">{{ t("web.friends.title") }}</a>
    </template>
    <ul v-else>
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
  </BottomSheet>
</template>

<script setup lang="ts">
import { Check, Send } from "lucide-vue-next";
import { ref, watch } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { sendFailure } from "../lib/send-failure";
import { wordToShare } from "../lib/share-word";
import { toast } from "../lib/toast";
import type { Friend } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";

// Kept after closing: the title must not empty while the sheet slides away.
const text = ref("");
const friends = ref<Friend[] | null>(null);
const failed = ref(false);
const busy = ref(false);
const sent = ref(new Set<number>());

watch(wordToShare, async (target) => {
  if (!target) return;
  text.value = target.text;
  friends.value = null;
  failed.value = false;
  sent.value = new Set();
  try {
    friends.value = (await api.friends()).items.filter((person) => person.state === "friend");
  } catch {
    failed.value = true;
  }
});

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
