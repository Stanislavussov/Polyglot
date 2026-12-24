<template>
  <!-- The name shows on every width: on phones the icon goes and the word stays. -->
  <!-- Saved is the same button, not another one in its place, so keyboard focus stays on it. -->
  <button type="button" :class="['btn-card shrink-0', !saved && '!bg-primary !text-primary-fg']" :aria-disabled="saved || undefined">
    <component :is="saved ? Check : BookmarkPlus" class="size-4 shrink-0 max-[429px]:hidden" stroke-width="2.5" aria-hidden="true" />
    {{ t(saved ? "web.translate.saved" : "web.translate.save") }}
  </button>
</template>

<script setup lang="ts">
import { BookmarkPlus, Check } from "lucide-vue-next";
import { t } from "../../lib/i18n";

/** `saved`: for a card that cannot take the word out again; one that can uses SaveToggle. */
defineProps<{ saved?: boolean }>();
</script>
