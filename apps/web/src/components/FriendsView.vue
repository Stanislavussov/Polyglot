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
      <button type="button" class="btn-secondary mt-3" @click="screen.load">{{ t("web.common.retry") }}</button>
    </div>
    <template v-else>
      <div v-if="climbing" class="card mt-4"><ClimbAsks @answered="(yes) => yes && openAddress('/path/')" /></div>
      <DictionaryInvitations :waiting="invitations" />
      <p v-if="people.length === 0" class="mt-6 text-base text-ink-muted">{{ t("web.friends.empty") }}</p>

      <div v-if="incoming.length" class="card mt-4">
        <h2 class="text-xl font-bold">{{ t("web.friends.incoming") }}</h2>
        <ul class="mt-2">
          <PersonRow v-for="person in incoming" :key="person.id" :nickname="person.nickname" :monster="person.monster">
            <button type="button" class="btn-secondary" :disabled="busy" :aria-label="`${t('web.friends.decline')}: ${person.nickname}`" @click="screen.decline(person)">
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
            :note="screen.noteOf(person)"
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
            <button type="button" class="btn-secondary" :disabled="busy" :aria-label="`${t('web.friends.cancel')}: ${person.nickname}`" @click="screen.remove(person)">
              {{ t("web.friends.cancel") }}
            </button>
          </PersonRow>
        </ul>
      </div>

      <div v-if="me?.features.progress" class="card mt-4">
        <label class="flex min-h-11 cursor-pointer items-center gap-3 text-base font-medium">
          <input type="checkbox" role="switch" class="switch" :checked="me.showsProgress" :disabled="switching" aria-describedby="shows-progress-hint" @change="screen.showProgress(!me.showsProgress)" />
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
import { createFriends, hasNews, inState } from "../client/friends";
import { openAddress } from "../dom/came-from";
import { inviteTokenIn } from "../lib/invite-link";
import type { Friend } from "../lib/types";
import type { BarAction } from "../vue/action-bar";
import { t } from "../vue/i18n";
import { me } from "../vue/me";
import { fieldsOf, useScreen } from "../vue/use-screen";
import ActionMenu from "./ActionMenu.vue";
import ClimbAsks from "./ClimbAsks.vue";
import DictionaryInvitations from "./DictionaryInvitations.vue";
import FriendInviteCard from "./FriendInviteCard.vue";
import InviteSheet from "./InviteSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";

const token = inviteTokenIn(window.location.pathname + window.location.search);
const screen = useScreen(createFriends);
const { people, invitations, failed, answer, busy, switching } = fieldsOf(screen);
const nickname = computed({ get: () => screen.get().nickname, set: screen.write });
const incoming = computed(() => inState(screen.get(), "incoming"));
const friends = computed(() => inState(screen.get(), "friend"));
const outgoing = computed(() => inState(screen.get(), "outgoing"));
const inviting = ref(false);
const field = ref<HTMLInputElement | null>(null);
const friendsTitle = ref<HTMLElement | null>(null);

const climbing = computed(screen.climbing);
/** Someone waits for an answer: that is then the one main action of the page, not adding one more. */
const asked = computed(() => token !== null || climbing.value || incoming.value.length > 0);

function joined(): void {
  // The link has done its work: a reload or a bookmark opens the plain page.
  window.history.replaceState(window.history.state, "", window.location.pathname);
  void screen.load();
}

async function ask(): Promise<void> {
  if (!(await screen.ask())) field.value?.focus();
}

async function accept(person: Friend): Promise<void> {
  if (!(await screen.accept(person))) return;
  // The pressed button is gone: focus goes to the list the person moved to.
  await nextTick();
  friendsTitle.value?.focus();
}

const profileOf = (person: Friend): string => `/friends/profile/?with=${person.id}`;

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
  onSelect: () => void screen.remove(person),
});

onMounted(screen.load);
</script>
