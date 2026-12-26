<template>
  <!-- Friends who call to climb together. What each will see of the other is said before the yes, not after. -->
  <ul v-if="asks.length" class="space-y-6">
    <li v-for="friend in asks" :key="friend.id" class="flex flex-wrap items-center gap-x-4 gap-y-3">
      <MonsterFigure :monster="friend.monster" face="smile" class="size-16 shrink-0" />
      <div class="min-w-0 flex-1 basis-48">
        <p class="break-words text-base font-semibold">{{ t("web.climb.from", { name: friend.nickname }) }}</p>
        <p class="text-sm text-ink-muted">{{ t("web.climb.sees") }}</p>
      </div>
      <div class="ml-auto flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" :aria-label="`${t('web.friends.decline')}: ${friend.nickname}`" @click="decline(friend.id)">{{ t("web.friends.decline") }}</button>
        <button type="button" :class="quiet ? 'btn-secondary' : 'btn-primary'" :disabled="busy" :aria-label="`${t('web.climb.join')}: ${friend.nickname}`" @click="join(friend.id)">{{ t("web.climb.join") }}</button>
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { companions, declineClimb, joinClimb } from "../lib/climb-together";
import { t } from "../lib/i18n";
import MonsterFigure from "./MonsterFigure.vue";

/** `quiet`: the screen has a main action of its own. */
defineProps<{ quiet?: boolean }>();
const emit = defineEmits<{ answered: [yes: boolean] }>();
const asks = computed(() => (companions.value ?? []).filter(({ state }) => state === "asks"));
const busy = ref(false);

async function join(friendId: number): Promise<void> {
  busy.value = true;
  if (await joinClimb(friendId)) emit("answered", true);
  busy.value = false;
}

function decline(friendId: number): void {
  void declineClimb(friendId);
  emit("answered", false);
}
</script>
