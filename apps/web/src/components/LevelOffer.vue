<template>
  <section class="card" aria-labelledby="level-offer-title">
    <div class="flex items-start justify-between gap-3">
      <h2 id="level-offer-title" class="min-w-0 text-xl font-bold">{{ t("web.path.choice.title") }}</h2>
      <button type="button" class="state-layer -my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-muted" :aria-label="t('web.push.noticeClose')" @click="emit('hide')">
        <X class="size-5" aria-hidden="true" />
      </button>
    </div>
    <p class="mt-1 text-base text-ink-muted">{{ t("web.path.choice.offer") }}</p>
    <a href="/path/" class="btn-secondary mt-4" @click="open">{{ t("web.firstSteps.plan") }}</a>
  </section>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { t } from "../lib/i18n";
import { isPlainClick } from "../lib/navigation";

const emit = defineEmits<{ open: []; hide: [] }>();

function open(event: MouseEvent): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("open");
}
</script>
