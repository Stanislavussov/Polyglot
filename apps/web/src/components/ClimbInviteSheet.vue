<template>
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.climb.invite") }}</template>
    <p class="text-base">{{ t("web.climb.sees") }}</p>
    <p v-if="failed" role="alert" class="mt-4 text-sm text-danger">{{ t("web.common.error") }}</p>
    <MonsterLoader v-else-if="!friends" :label="t('web.common.loading')" />
    <template v-else>
      <ul v-if="friends.length" class="mt-4">
        <PersonRow v-for="friend in friends" :key="friend.id" :nickname="friend.nickname" :monster="friend.monster">
          <!-- Still focusable once asked: a disabled button would drop the keyboard back to the top of the page. -->
          <button
            type="button"
            class="btn-secondary min-w-36"
            :aria-disabled="asked.has(friend.id)"
            :aria-label="`${t(asked.has(friend.id) ? 'web.friends.sent' : 'web.climb.ask')}: ${friend.nickname}`"
            @click="ask(friend)"
          >
            <component :is="asked.has(friend.id) ? Check : UserPlus" class="size-5" aria-hidden="true" />
            {{ t(asked.has(friend.id) ? "web.friends.sent" : "web.climb.ask") }}
          </button>
        </PersonRow>
      </ul>
      <p class="mt-4 text-base text-ink-muted">{{ t("web.climb.linkText") }}</p>
      <ShareLinks class="mt-3" :link="link" :message="t('web.climb.message')" :failed="linkFailed" />
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Check, UserPlus } from "lucide-vue-next";
import { ref, watch } from "vue";
import { api } from "../lib/api";
import { askToClimb } from "../lib/climb-together";
import { t } from "../lib/i18n";
import { inviteLink } from "../lib/invite-link";
import type { LearnerProfile } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";
import ShareLinks from "./ShareLinks.vue";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const friends = ref<(LearnerProfile & { id: number })[] | null>(null);
const failed = ref(false);
const asked = ref(new Set<number>());
const link = ref<string | null>(null);
const linkFailed = ref<string | null>(null);

// The link is made before a button is pressed: Safari opens the share sheet only straight from the tap.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    friends.value = null;
    failed.value = false;
    asked.value = new Set();
    link.value = null;
    linkFailed.value = null;
    void api.friendsToClimb().then(
      (answer) => {
        friends.value = answer.friends;
      },
      () => {
        failed.value = true;
      },
    );
    void api.climbLink().then(
      ({ token }) => {
        link.value = inviteLink(window.location.origin, token);
      },
      () => {
        linkFailed.value = "web.common.error";
      },
    );
  },
);

async function ask(friend: LearnerProfile & { id: number }): Promise<void> {
  if (asked.value.has(friend.id)) return;
  asked.value.add(friend.id);
  if (!(await askToClimb(friend))) asked.value.delete(friend.id);
}
</script>
