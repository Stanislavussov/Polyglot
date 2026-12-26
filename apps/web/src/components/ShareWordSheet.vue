<template>
  <BottomSheet :open="target !== null" @close="client.sharing.close">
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
            @click="client.sharing.send(friend.id)"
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
import { nextTick, ref } from "vue";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { fieldsOf } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";
import ShareLinks from "./ShareLinks.vue";

const { target, text, friends, failed, busy, sent, byLink, link, linkFailed, message } = fieldsOf(client.sharing);
const linkText = ref<HTMLElement | null>(null);

async function toLink(): Promise<void> {
  void client.sharing.makeLink();
  // The pressed button is gone: focus goes to what replaced it.
  await nextTick();
  linkText.value?.focus();
}
</script>
