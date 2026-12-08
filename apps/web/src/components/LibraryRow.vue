<template>
  <!-- One saved video or article in "My videos" / "My articles": status icon, title, Open once it is ready. -->
  <li class="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-muted">
    <span class="flex min-w-0 items-center gap-2">
      <Check v-if="status === 'completed'" class="size-4 shrink-0 text-primary" aria-hidden="true" />
      <X v-else-if="status === 'failed'" class="size-4 shrink-0 text-danger" aria-hidden="true" />
      <Loader2 v-else class="size-4 shrink-0 animate-spin" aria-hidden="true" />
      <span class="truncate">{{ title }}</span>
      <span v-if="meta" class="hidden shrink-0 text-ink-muted sm:inline">· {{ meta }}</span>
    </span>
    <button v-if="status === 'completed'" type="button" class="btn-secondary shrink-0" @click="emit('open')">
      {{ t("web.learn.videos.open") }}
    </button>
  </li>
</template>

<script setup lang="ts">
import { Check, Loader2, X } from "lucide-vue-next";
import { t } from "../lib/i18n";

defineProps<{ status: "pending" | "processing" | "completed" | "failed"; title: string; meta?: string | null }>();
const emit = defineEmits<{ open: [] }>();
</script>
