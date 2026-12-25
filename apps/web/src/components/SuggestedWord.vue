<template>
  <li class="flex flex-wrap items-center gap-x-3 gap-y-2">
    <div class="min-w-0 flex-1 basis-32 break-words text-base"><slot /></div>
    <GameSave :word="word" :state="saved ? 'saved' : 'unsaved'" :aria-busy="saving || undefined" :class="saving && 'opacity-60'" @save="emit('save')" />
    <LimitNotice v-if="failed && limit" class="basis-full" :reset-at="limit.resetAt" />
    <p v-else-if="failed" role="alert" class="basis-full text-sm text-danger">{{ t("web.common.error") }}</p>
  </li>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import GameSave from "./GameSave.vue";
import LimitNotice from "./LimitNotice.vue";

/** A word the app suggests, with its own Save: nothing the learner may want to keep is only to be read. */
defineProps<{ word: string; saved: boolean; saving: boolean; failed: boolean; limit: { resetAt?: string } | null }>();
const emit = defineEmits<{ save: [] }>();
</script>
