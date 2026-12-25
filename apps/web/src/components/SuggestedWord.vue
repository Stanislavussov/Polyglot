<template>
  <li class="break-words text-base">
    <slot name="before" />
    <!-- The word itself is the button: a pill at the end of the row was too big, and it was unclear which line it saved (owner, 2026-12-25). -->
    <button
      type="button"
      :class="['relative max-w-full break-words rounded-lg text-left after:absolute after:-inset-2 after:content-[\'\']', saving && 'opacity-60']"
      :aria-label="`${label}: ${word}`"
      :title="label"
      :aria-disabled="saved || undefined"
      :aria-busy="saving || undefined"
      @click="emit('save')"
    >
      <b :lang="lang" :class="!saved && 'underline decoration-dotted decoration-2 underline-offset-4'">{{ word }}</b>
      <component :is="saved ? Check : BookmarkPlus" class="ml-1.5 inline size-4 align-[-0.125em] text-primary-text" aria-hidden="true" />
    </button>
    <p class="text-sm"><slot /></p>
    <LimitNotice v-if="failed && limit" class="mt-2" :reset-at="limit.resetAt" />
    <p v-else-if="failed" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
  </li>
</template>

<script setup lang="ts">
import { BookmarkPlus, Check } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import LimitNotice from "./LimitNotice.vue";

/** A word the app suggests, saved by a tap on it: nothing the learner may want to keep is only to be read. */
const props = defineProps<{
  word: string;
  lang: string;
  saved: boolean;
  saving: boolean;
  failed: boolean;
  limit: { resetAt?: string } | null;
}>();
const emit = defineEmits<{ save: [] }>();
const label = computed(() => t(props.saved ? "web.translate.saved" : "web.translate.save"));
</script>
