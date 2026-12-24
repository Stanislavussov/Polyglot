<template>
  <!-- Friends' shared dictionaries that wait for this learner's yes. -->
  <ul v-if="invitations.length" class="mt-4 space-y-4">
    <li v-for="invitation in invitations" :key="invitation.sharedId" class="card flex flex-wrap items-center gap-x-4 gap-y-3" aria-live="polite">
      <MonsterFigure :monster="invitation.admin.monster" :face="joined.has(invitation.sharedId) ? 'happy' : 'smile'" class="size-16 shrink-0" />
      <div class="min-w-0 flex-1 basis-48">
        <p class="break-words text-base">
          {{ joined.has(invitation.sharedId) ? t("web.shared.joined") : t("web.shared.from", { name: invitation.admin.nickname }) }}
        </p>
        <p class="break-words text-xl font-semibold">{{ invitation.icon ? `${invitation.icon} ` : "" }}{{ invitation.name }}</p>
        <p class="text-sm text-ink-muted">{{ t("web.shared.words", { n: invitation.words }) }}</p>
      </div>
      <a
        v-if="joined.has(invitation.sharedId)"
        ref="openLinks"
        :href="`/dictionary/?dict=${joined.get(invitation.sharedId)}`"
        class="btn-primary ml-auto"
      >{{ t("web.shared.open") }}</a>
      <div v-else class="ml-auto flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" :disabled="busy" @click="answer(invitation, false)">{{ t("web.friends.decline") }}</button>
        <button type="button" class="btn-primary" :disabled="busy" @click="answer(invitation, true)">{{ t("web.shared.join") }}</button>
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { me } from "../lib/me-store";
import { toast } from "../lib/toast";
import type { DictionaryInvitation } from "../lib/types";
import MonsterFigure from "./MonsterFigure.vue";

// Mirrors MAX_SHARED_DICTIONARIES in core; the server is what enforces it.
const MAX_SHARED_DICTIONARIES = 10;

const props = defineProps<{ waiting: DictionaryInvitation[] }>();

// A copy: an answered one leaves it, or stays with the link to open it.
const invitations = ref(props.waiting);
/** Accepted on this visit, with the dictionary each one became. */
const joined = ref(new Map<number, number>());
const busy = ref(false);
// News while the page is open: the accepted ones are no longer waiting, and keep their link.
watch(
  () => props.waiting,
  (waiting) => {
    const accepted = invitations.value.filter(
      ({ sharedId }) => joined.value.has(sharedId) && !waiting.some((invitation) => invitation.sharedId === sharedId),
    );
    invitations.value = [...accepted, ...waiting];
  },
);
const openLinks = ref<HTMLAnchorElement[]>([]);

function drop(sharedId: number): void {
  invitations.value = invitations.value.filter((invitation) => invitation.sharedId !== sharedId);
}

async function answer({ sharedId }: DictionaryInvitation, accept: boolean): Promise<void> {
  busy.value = true;
  try {
    const { dictionaryId } = await api.answerDictionaryInvitation(sharedId, accept);
    if (me.value) me.value = { ...me.value, dictionaryInvites: Math.max(0, me.value.dictionaryInvites - 1) };
    if (dictionaryId === null) return drop(sharedId);
    joined.value = new Map([...joined.value, [sharedId, dictionaryId]]);
    // The pressed button is gone: focus goes to what replaced it.
    await nextTick();
    openLinks.value.at(-1)?.focus();
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    if (status === 404) drop(sharedId);
    toast(
      status === 404
        ? t("web.shared.gone")
        : status === 409
          ? t("web.shared.tooMany", { n: MAX_SHARED_DICTIONARIES })
          : t("web.common.error"),
    );
  } finally {
    busy.value = false;
  }
}
</script>
