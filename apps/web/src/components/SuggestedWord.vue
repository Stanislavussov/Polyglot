<template>
  <li class="break-words text-base">
    <slot name="before" />
    <b :lang="lang">{{ word }}</b>
    <!-- Right after its word: at the end of the row it was unclear which line it saved, and a pill with a name was too big (owner, 2026-12-25). -->
    <button
      type="button"
      :class="[
        'state-layer relative ml-2 inline-grid size-7 place-items-center rounded-full align-middle after:absolute after:-inset-2 after:rounded-full after:content-[\'\']',
        saved ? 'bg-secondary text-secondary-fg' : 'bg-primary text-primary-fg',
        saving && 'opacity-60',
      ]"
      :aria-label="`${label}: ${word}`"
      :title="label"
      :aria-disabled="saved || undefined"
      :aria-busy="saving || undefined"
      @click="emit('save')"
    >
      <component :is="saved ? Check : BookmarkPlus" class="size-4" aria-hidden="true" />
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

/** A word the app suggests, with its own Save: nothing the learner may want to keep is only to be read. */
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
