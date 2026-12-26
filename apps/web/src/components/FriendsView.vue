<template>
  <section>
    <h1 class="page-title">{{ t("web.friends.title") }}</h1>

    <FriendInviteCard v-if="token" :token="token" @joined="joined" />

    <div class="card mt-6">
      <form @submit.prevent="ask">
        <label for="friend-nickname" class="text-base font-medium">{{ t("web.friends.nickname") }}</label>
        <div class="mt-2 flex flex-wrap gap-2">
          <input
            id="friend-nickname"
            ref="field"
            v-model="nickname"
            class="field min-w-0 flex-1 basis-48"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            maxlength="40"
            :aria-invalid="answer?.bad ?? false"
            aria-describedby="friend-answer"
            @input="answer = null"
          />
          <button type="submit" :class="asked ? 'btn-secondary' : 'btn-primary'" :disabled="busy || !nickname.trim()">{{ t("web.friends.add") }}</button>
        </div>
        <!-- Two lines are kept for the answer, so the button below stays where it was. -->
        <p id="friend-answer" class="mt-2 min-h-12 break-words text-sm" :class="answer?.bad ? 'text-danger' : 'text-ink-muted'" aria-live="polite">
          {{ answer?.text ?? t("web.friends.hint") }}
        </p>
      </form>
      <button type="button" class="btn-secondary mt-2 max-w-full whitespace-normal text-center" @click="inviting = true">
        <Link2 class="size-5 shrink-0" aria-hidden="true" />{{ t("web.friends.invite") }}
      </button>
    </div>

    <MonsterLoader v-if="!people && !failed" :label="t('web.common.loading')" />
    <div v-else-if="!people" class="card mt-4">
      <p role="alert" class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-secondary mt-3" @click="load">{{ t("web.common.retry") }}</button>
    </div>
    <template v-else>
      <div v-if="climbing" class="card mt-4"><ClimbAsks @answered="(yes) => yes && openAddress('/path/')" /></div>
      <DictionaryInvitations :waiting="invitations" />
      <p v-if="people.length === 0" class="mt-6 text-base text-ink-muted">{{ t("web.friends.empty") }}</p>

      <div v-if="incoming.length" class="card mt-4">
        <h2 class="text-xl font-bold">{{ t("web.friends.incoming") }}</h2>
        <ul class="mt-2">
          <PersonRow v-for="person in incoming" :key="person.id" :nickname="person.nickname" :monster="person.monster">
            <button type="button" class="btn-secondary" :disabled="busy" :aria-label="`${t('web.friends.decline')}: ${person.nickname}`" @click="change(() => api.answerFriend(person.id, false))">
              {{ t("web.friends.decline") }}
            </button>
            <button type="button" class="btn-primary" :disabled="busy" :aria-label="`${t('web.friends.accept')}: ${person.nickname}`" @click="accept(person)">
              {{ t("web.friends.accept") }}
            </button>
          </PersonRow>
        </ul>
      </div>

      <div v-if="friends.length" class="card mt-4">
        <h2 ref="friendsTitle" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.friends.title") }}</h2>
        <ul class="mt-2">
          <PersonRow
            v-for="person in friends"
            :key="person.id"
            :nickname="person.nickname"
            :monster="person.monster"
            :href="hasNews(person) ? `/friends/words/?with=${person.id}` : profileOf(person)"
            :note="noteOf(person)"
            :fresh="hasNews(person)"
          >
            <ActionMenu :actions="[profile(person), removal(person)]" />
          </PersonRow>
        </ul>
      </div>

      <div v-if="outgoing.length" class="card mt-4">
        <h2 class="text-xl font-bold">{{ t("web.friends.outgoing") }}</h2>
        <ul class="mt-2">
          <PersonRow v-for="person in outgoing" :key="person.id" :nickname="person.nickname" :monster="person.monster">
            <button type="button" class="btn-secondary" :disabled="busy" :aria-label="`${t('web.friends.cancel')}: ${person.nickname}`" @click="change(() => api.removeFriend(person.id))">
              {{ t("web.friends.cancel") }}
            </button>
          </PersonRow>
        </ul>
      </div>

      <div v-if="me?.features.progress" class="card mt-4">
        <label class="flex min-h-11 cursor-pointer items-center gap-3 text-base font-medium">
          <input type="checkbox" role="switch" class="switch" :checked="me.showsProgress" :disabled="switching" aria-describedby="shows-progress-hint" @change="showProgress(!me.showsProgress)" />
          {{ t("web.friends.showProgress") }}
        </label>
        <p id="shows-progress-hint" class="mt-1 text-sm text-ink-muted">{{ t("web.friends.showProgressHint") }}</p>
      </div>
    </template>

    <InviteSheet :open="inviting" @close="inviting = false" />
  </section>
</template>

<script setup lang="ts">
import { Link2, UserMinus, UserRound } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import type { BarAction } from "../lib/action-bar";
import { api } from "../lib/api";
import { openAddress } from "../lib/came-from";
import { companions, loadCompanions } from "../lib/climb-together";
import { t } from "../lib/i18n";
import { inviteTokenIn } from "../lib/invite-link";
import { me } from "../lib/me-store";
import { oneAtATime } from "../lib/one-at-a-time";
import { featureAccess } from "../lib/paid-features";
import { useFriendNews } from "../lib/friend-news";
import { toast } from "../lib/toast";
import type { AskFriendOutcome, DictionaryInvitation, Friend, FriendInList } from "../lib/types";
import ActionMenu from "./ActionMenu.vue";
import ClimbAsks from "./ClimbAsks.vue";
import DictionaryInvitations from "./DictionaryInvitations.vue";
import FriendInviteCard from "./FriendInviteCard.vue";
import InviteSheet from "./InviteSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";

const REPLIES: Record<AskFriendOutcome, { key: string; bad: boolean }> = {
  asked: { key: "web.friends.asked", bad: false },
  friends: { key: "web.friends.nowFriends", bad: false },
  already: { key: "web.friends.already", bad: false },
  unknown: { key: "web.friends.unknown", bad: true },
  self: { key: "web.friends.self", bad: true },
  too_many: { key: "web.friends.tooMany", bad: true },
};

const token = inviteTokenIn(window.location.pathname + window.location.search);
const people = ref<FriendInList[] | null>(null);
const failed = ref(false);
const nickname = ref("");
const answer = ref<{ text: string; bad: boolean } | null>(null);
const busy = ref(false);
const inviting = ref(false);
const switching = ref(false);
const invitations = ref<DictionaryInvitation[]>([]);
const field = ref<HTMLInputElement | null>(null);
const friendsTitle = ref<HTMLElement | null>(null);

/** A friend waits for an answer about climbing together. */
const climbing = computed(() => companions.value?.some(({ state }) => state === "asks"));

const inState = (state: Friend["state"]) => computed(() => (people.value ?? []).filter((person) => person.state === state));
const incoming = inState("incoming");
const friends = inState("friend");
const outgoing = inState("outgoing");
/** Someone waits for an answer: that is then the one main action of the page, not adding one more. */
const asked = computed(() => token !== null || climbing.value || incoming.value.length > 0);

function show(items: FriendInList[]): void {
  people.value = items;
  if (me.value) me.value = { ...me.value, friendRequests: incoming.value.length };
}

const load = oneAtATime(async () => {
  failed.value = false;
  try {
    // Together, so nothing moves down when the second answer comes; without the invitations the page still works.
    const [friends, waiting] = await Promise.all([api.friends(), api.dictionaryInvitations().catch(() => ({ items: [] })), featureAccess("path") === "ok" && loadCompanions()]);
    invitations.value = waiting.items;
    show(friends.items);
  } catch {
    // A list already shown stays when a refresh fails.
    failed.value = people.value === null;
  }
});

function joined(): void {
  // The link has done its work: a reload or a bookmark opens the plain page.
  window.history.replaceState(window.history.state, "", window.location.pathname);
  void load();
}

async function ask(): Promise<void> {
  const name = nickname.value.trim();
  busy.value = true;
  try {
    const { outcome, items } = await api.askFriend(name);
    show(items);
    const reply = REPLIES[outcome];
    answer.value = { text: t(reply.key, { name }), bad: reply.bad };
    if (!reply.bad) nickname.value = "";
  } catch {
    answer.value = { text: t("web.common.error"), bad: true };
  } finally {
    busy.value = false;
  }
  if (answer.value?.bad) field.value?.focus();
}

async function change(request: () => Promise<{ items: FriendInList[] }>): Promise<boolean> {
  busy.value = true;
  try {
    show((await request()).items);
    return true;
  } catch {
    toast(t("web.common.error"));
    return false;
  } finally {
    busy.value = false;
  }
}

async function showProgress(shown: boolean): Promise<void> {
  if (!me.value) return;
  const before = me.value.showsProgress;
  // The switch has moved under the finger already; the state follows it, or takes it back.
  me.value = { ...me.value, showsProgress: shown };
  switching.value = true;
  try {
    await api.showProgress(shown);
  } catch {
    me.value = { ...me.value, showsProgress: before };
    toast(t("web.common.error"));
  } finally {
    switching.value = false;
  }
}

async function accept(person: Friend): Promise<void> {
  if (!(await change(() => api.answerFriend(person.id, true)))) return;
  toast(t("web.friends.nowFriends", { name: person.nickname }));
  // The pressed button is gone: focus goes to the list the person moved to.
  await nextTick();
  friendsTitle.value?.focus();
}

const profileOf = (person: Friend): string => `/friends/profile/?with=${person.id}`;

const hasNews = (person: FriendInList): boolean => person.newWords + person.newReactions > 0;

function noteOf({ newWords, newReactions }: FriendInList): string {
  if (newWords) return t("web.friends.newWords", { n: newWords });
  return newReactions ? t("web.friends.newReactions", { n: newReactions }) : t("web.friends.profile");
}

const profile = (person: Friend): BarAction => ({
  key: "profile",
  label: t("web.friends.profile"),
  icon: UserRound,
  href: profileOf(person),
});

const removal = (person: Friend): BarAction => ({
  key: "remove",
  label: t("web.friends.remove"),
  icon: UserMinus,
  danger: true,
  onSelect: () => void change(() => api.removeFriend(person.id)),
});

onMounted(load);
useFriendNews(() => void load());
</script>
