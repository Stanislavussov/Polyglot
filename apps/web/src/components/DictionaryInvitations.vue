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
import { createInvitations } from "../client/dictionary-people";
import type { DictionaryInvitation } from "../lib/types";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import MonsterFigure from "./MonsterFigure.vue";

const props = defineProps<{ waiting: readonly DictionaryInvitation[] }>();

const list = useScreen(createInvitations, props.waiting);
const { invitations, joined, busy } = fieldsOf(list);
watch(() => props.waiting, list.renew);

const openLinks = ref<HTMLAnchorElement[]>([]);

async function answer(invitation: DictionaryInvitation, accept: boolean): Promise<void> {
  if (!(await list.answer(invitation, accept))) return;
  // The pressed button is gone: focus goes to what replaced it.
  await nextTick();
  openLinks.value.at(-1)?.focus();
}
</script>
