<template>
  <!-- What a friend's link opens: who invites, and one button. A tap, not the visit itself, makes them friends. -->
  <div class="card mt-6 flex flex-col items-center text-center" aria-live="polite">
    <MonsterLoader v-if="busy && !answer" compact :label="t('web.common.loading')" />
    <template v-else-if="answer && answer.status !== 'expired'">
      <MonsterFigure :monster="answer.inviter.monster" :face="answer.status === 'friends' ? 'happy' : 'smile'" class="size-32" />
      <p ref="result" tabindex="-1" class="mt-4 max-w-full break-words text-xl font-semibold outline-none">{{ text }}</p>
      <button v-if="answer.status === 'open'" type="button" class="btn-primary mt-4" :disabled="busy" @click="ask(api.acceptFriendInvite)">
        {{ t("web.friends.join") }}
      </button>
    </template>
    <p v-else-if="answer" class="text-base">{{ t("web.friends.expired") }}</p>
    <p v-if="failed" role="alert" class="mt-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <button v-if="failed && !answer" type="button" class="btn-secondary mt-3" @click="ask(api.openFriendInvite)">{{ t("web.common.retry") }}</button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { FriendInviteAnswer } from "../lib/types";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";

const props = defineProps<{ token: string }>();
const emit = defineEmits<{ joined: [] }>();

const answer = ref<FriendInviteAnswer | null>(null);
const busy = ref(true);
const failed = ref(false);
const result = ref<HTMLElement | null>(null);

const text = computed(() => {
  if (!answer.value || answer.value.status === "expired") return "";
  if (answer.value.status === "own") return t("web.friends.ownLink");
  const name = answer.value.inviter.nickname;
  return t(answer.value.status === "friends" ? "web.friends.nowFriends" : "web.friends.from", { name });
});

async function ask(request: (token: string) => Promise<FriendInviteAnswer>): Promise<void> {
  const joining = request === api.acceptFriendInvite;
  busy.value = true;
  failed.value = false;
  try {
    answer.value = await request(props.token);
    if (!joining) return;
    emit("joined");
    // The pressed button is gone: focus goes to what replaced it.
    await nextTick();
    result.value?.focus();
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

onMounted(() => void ask(api.openFriendInvite));
</script>
