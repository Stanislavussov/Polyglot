<template>
  <!-- Who keeps this dictionary together, and, for its admin, inviting friends and taking people out. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.shared.together") }}</template>
    <div v-if="failed">
      <p role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-secondary mt-3" @click="people.retry">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else-if="!team" :label="t('web.common.loading')" />
    <p v-else-if="leaving" ref="question" tabindex="-1" class="break-words text-base outline-none">
      {{ t("web.shared.removeConfirm", { name: leaving.nickname }) }}
    </p>
    <template v-else>
      <p class="text-base">{{ t(team.people.length ? "web.shared.rules" : "web.shared.intro") }}</p>

      <template v-if="team.people.length">
        <h3 ref="peopleTitle" tabindex="-1" class="mt-5 text-xl font-bold outline-none">{{ t("web.shared.people", { n: membersOf(state) }) }}</h3>
        <ul class="mt-1">
          <PersonRow v-for="person in team.people" :key="person.id" :nickname="person.nickname" :monster="person.monster" :note="note(person)">
            <button
              v-if="team.admin && person.role !== 'admin'"
              type="button"
              class="btn-icon-danger"
              :disabled="busy"
              :aria-label="`${removeLabel(person)}: ${person.nickname}`"
              :title="removeLabel(person)"
              @click="person.role === 'invited' ? remove(person) : ask(person)"
            >
              <Trash2 class="size-4" aria-hidden="true" />
            </button>
          </PersonRow>
        </ul>

        <template v-if="team.team">
          <h3 class="mt-5 text-xl font-bold">{{ t("web.rewards.team") }}</h3>
          <p class="mt-2 text-base text-ink-muted">{{ t("web.rewards.teamIntro") }}</p>
          <DaysBar
            v-if="nextTeamStep"
            class="mt-3"
            :label="t('web.rewards.teamDays', { n: Math.min(team.team.days, nextTeamStep), total: nextTeamStep })"
            :days="team.team.days"
            :total="nextTeamStep"
          />
          <a href="/progress/" class="btn-secondary mt-4"><Award class="size-5" aria-hidden="true" />{{ t("web.rewards.title") }}</a>
        </template>
      </template>

      <template v-if="team.admin">
        <template v-if="invitable.length">
          <h3 class="mt-5 text-xl font-bold">{{ t("web.shared.inviteTo") }}</h3>
          <ul class="mt-1">
            <PersonRow v-for="friend in invitable" :key="friend.id" :nickname="friend.nickname" :monster="friend.monster">
              <button
                type="button"
                class="btn-secondary"
                :disabled="busy"
                :aria-label="`${t('web.shared.invite')}: ${friend.nickname}`"
                @click="invite(friend.id)"
              >
                <UserPlus class="size-5" aria-hidden="true" />{{ t("web.shared.invite") }}
              </button>
            </PersonRow>
          </ul>
        </template>
        <template v-else-if="friends.length === 0">
          <p class="mt-4 text-base text-ink-muted">{{ t("web.friends.noFriends") }}</p>
          <a href="/friends/" class="btn-primary mt-4">{{ t("web.friends.title") }}</a>
        </template>
      </template>
    </template>
    <template v-if="leaving" #footer>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="busy" @click="keep">{{ t("web.dictionaries.cancel") }}</button>
        <button type="button" class="btn-danger" :disabled="busy" @click="remove(leaving)">{{ t("web.shared.removePerson") }}</button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Award, Trash2, UserPlus } from "lucide-vue-next";
import { computed, nextTick, ref, watch } from "vue";
import { createDictionaryPeople, friendsToInvite, membersOf, nextTeamStep as stepAfter } from "../client/dictionary-people";
import type { DictionaryPerson } from "../lib/types";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import { useStore } from "../vue/use-store";
import BottomSheet from "./BottomSheet.vue";
import DaysBar from "./DaysBar.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";

const props = defineProps<{ open: boolean; dictionaryId: number; teamDays: number }>();
/** `shared`: the first invitation has made the dictionary a shared one. */
const emit = defineEmits<{ close: []; shared: [] }>();

const people = useScreen(createDictionaryPeople, () => emit("shared"));
const state = useStore(people);
const { team, friends, failed, busy, leaving } = fieldsOf(people);
const invitable = computed(() => friendsToInvite(state.value));
const nextTeamStep = computed(() => stepAfter(props.teamDays));

const peopleTitle = ref<HTMLElement | null>(null);
const question = ref<HTMLElement | null>(null);

const note = ({ role }: DictionaryPerson): string | undefined =>
  role === "member" ? undefined : t(role === "admin" ? "web.shared.admin" : "web.shared.invited");
const removeLabel = ({ role }: DictionaryPerson): string =>
  t(role === "invited" ? "web.shared.cancelInvite" : "web.shared.removePerson");

watch(
  () => props.open,
  (open) => {
    if (open) void people.open(props.dictionaryId);
  },
);

// The pressed button is gone: focus goes to what has changed.
async function focusTitle(): Promise<void> {
  await nextTick();
  peopleTitle.value?.focus();
}

async function ask(person: DictionaryPerson): Promise<void> {
  people.ask(person);
  await nextTick();
  question.value?.focus();
}

function keep(): void {
  people.keep();
  void focusTitle();
}

async function remove(person: DictionaryPerson): Promise<void> {
  if (await people.remove(person)) await focusTitle();
}

async function invite(friendId: number): Promise<void> {
  if (await people.invite(friendId)) await focusTitle();
}
</script>
