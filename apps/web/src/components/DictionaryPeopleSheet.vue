<template>
  <!-- Who keeps this dictionary together, and, for its admin, inviting friends and taking people out. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.shared.together") }}</template>
    <div v-if="failed">
      <p role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-secondary mt-3" @click="load">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else-if="!state" :label="t('web.common.loading')" />
    <p v-else-if="leaving" ref="question" tabindex="-1" class="break-words text-base outline-none">
      {{ t("web.shared.removeConfirm", { name: leaving.nickname }) }}
    </p>
    <template v-else>
      <p class="text-base">{{ t(state.people.length ? "web.shared.rules" : "web.shared.intro") }}</p>

      <template v-if="state.people.length">
        <h3 ref="peopleTitle" tabindex="-1" class="mt-5 text-xl font-bold outline-none">{{ t("web.shared.people", { n: members }) }}</h3>
        <ul class="mt-1">
          <PersonRow v-for="person in state.people" :key="person.id" :nickname="person.nickname" :monster="person.monster" :note="note(person)">
            <button
              v-if="state.admin && person.role !== 'admin'"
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

        <template v-if="state.team">
          <h3 class="mt-5 text-xl font-bold">{{ t("web.rewards.team") }}</h3>
          <p class="mt-2 text-base text-ink-muted">{{ t("web.rewards.teamIntro") }}</p>
          <DaysBar
            v-if="nextTeamStep"
            class="mt-3"
            :label="t('web.rewards.teamDays', { n: Math.min(state.team.days, nextTeamStep), total: nextTeamStep })"
            :days="state.team.days"
            :total="nextTeamStep"
          />
          <a href="/progress/" class="btn-secondary mt-4"><Award class="size-5" aria-hidden="true" />{{ t("web.rewards.title") }}</a>
        </template>
      </template>

      <template v-if="state.admin">
        <template v-if="others.length">
          <h3 class="mt-5 text-xl font-bold">{{ t("web.shared.inviteTo") }}</h3>
          <ul class="mt-1">
            <PersonRow v-for="friend in others" :key="friend.id" :nickname="friend.nickname" :monster="friend.monster">
              <button
                type="button"
                class="btn-secondary"
                :disabled="busy"
                :aria-label="`${t('web.shared.invite')}: ${friend.nickname}`"
                @click="change(() => api.inviteToDictionary(dictionaryId, friend.id))"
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
import { TEAM_REWARDS } from "@polyglot/core/rewards";
import { Award, Trash2, UserPlus } from "lucide-vue-next";
import { computed, nextTick, ref, watch } from "vue";
import { ApiError, api } from "../platform/api";
import { MAX_DICTIONARY_PEOPLE, MAX_SHARED_DICTIONARIES } from "../lib/dictionary-limits";
import { t } from "../vue/i18n";
import { toast } from "../vue/toast";
import type { DictionaryPeople, DictionaryPerson, Friend } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import DaysBar from "./DaysBar.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";

const props = defineProps<{ open: boolean; dictionaryId: number; teamDays: number }>();
/** `shared`: the first invitation has made the dictionary a shared one. */
const emit = defineEmits<{ close: []; shared: [] }>();

const state = ref<DictionaryPeople | null>(null);
const friends = ref<Friend[]>([]);
const failed = ref(false);
const busy = ref(false);
const peopleTitle = ref<HTMLElement | null>(null);

const members = computed(() => state.value?.people.filter((person) => person.role !== "invited").length ?? 0);
const nextTeamStep = computed(() => TEAM_REWARDS.find(({ days }) => days > props.teamDays)?.days);
/** The member the admin is asked about. An invitation is taken back at once: it can be sent again. */
const leaving = ref<DictionaryPerson | null>(null);
const question = ref<HTMLElement | null>(null);

const others = computed(() =>
  friends.value.filter((friend) => !state.value?.people.some((person) => person.id === friend.id)),
);

const note = ({ role }: DictionaryPerson): string | undefined =>
  role === "member" ? undefined : t(role === "admin" ? "web.shared.admin" : "web.shared.invited");
const removeLabel = ({ role }: DictionaryPerson): string =>
  t(role === "invited" ? "web.shared.cancelInvite" : "web.shared.removePerson");

async function load(): Promise<void> {
  failed.value = false;
  leaving.value = null;
  state.value = null;
  try {
    const [people, list] = await Promise.all([api.dictionaryPeople(props.dictionaryId), api.friends()]);
    friends.value = list.items.filter((person) => person.state === "friend");
    state.value = people;
  } catch {
    failed.value = true;
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) void load();
  },
);

function reason(error: unknown): string {
  const code = error instanceof ApiError ? error.code : null;
  if (code === "full") return t("web.shared.full", { n: MAX_DICTIONARY_PEOPLE });
  if (code === "too_many") return t("web.shared.tooMany", { n: MAX_SHARED_DICTIONARIES });
  return t("web.common.error");
}

async function ask(person: DictionaryPerson): Promise<void> {
  leaving.value = person;
  await nextTick();
  question.value?.focus();
}

async function keep(): Promise<void> {
  leaving.value = null;
  await nextTick();
  peopleTitle.value?.focus();
}

const remove = (person: DictionaryPerson): Promise<void> =>
  change(() => api.removeFromDictionary(props.dictionaryId, person.id));

async function change(request: () => Promise<DictionaryPeople>): Promise<void> {
  const wasShared = (state.value?.people.length ?? 0) > 0;
  busy.value = true;
  try {
    state.value = await request();
    leaving.value = null;
    if (!wasShared) emit("shared");
    // The pressed button is gone: focus goes to the list that has changed.
    await nextTick();
    peopleTitle.value?.focus();
  } catch (error) {
    toast(reason(error));
  } finally {
    busy.value = false;
  }
}
</script>
