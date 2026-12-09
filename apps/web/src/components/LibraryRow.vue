<template>
  <!-- One saved video or article in "My videos" / "My articles": status icon, title, Open once it is ready. -->
  <li class="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-muted">
    <span class="flex min-w-0 items-center gap-2">
      <Check v-if="status === 'completed'" class="size-4 shrink-0 text-primary" aria-hidden="true" />
      <X v-else-if="status === 'failed'" class="size-4 shrink-0 text-danger" aria-hidden="true" />
      <Loader2 v-else-if="status === 'processing'" class="size-4 shrink-0 animate-spin" aria-hidden="true" />
      <Pause v-else class="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
      <span class="truncate">{{ title }}</span>
      <span v-if="status !== 'completed'" class="shrink-0 text-ink-muted">· {{ t(`web.learn.status.${status}`) }}</span>
      <span v-else-if="meta" class="hidden shrink-0 text-ink-muted sm:inline">· {{ meta }}</span>
    </span>
    <button v-if="status === 'completed'" type="button" class="btn-secondary shrink-0" @click="emit('open')">
      {{ t("web.learn.videos.open") }}
    </button>
    <!-- Left before Pick words was pressed: the same question again, instead of a row that waits for ever. -->
    <button v-else-if="status === 'pending'" type="button" class="btn-secondary shrink-0" @click="emit('resume')">
      {{ t("web.learn.resume") }}
    </button>
  </li>
</template>

<script setup lang="ts">
import { Check, Loader2, Pause, X } from "lucide-vue-next";
import { t } from "../lib/i18n";

defineProps<{ status: "pending" | "processing" | "completed" | "failed"; title: string; meta?: string | null }>();
const emit = defineEmits<{ open: []; resume: [] }>();
</script>
