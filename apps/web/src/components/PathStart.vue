<template>
  <!-- Two answers to one question, so two equal tiles: whoever starts from nothing has no use for a test. -->
  <ClimbCard aria-labelledby="path-where">
    <h2 id="path-where" class="text-2xl font-semibold">{{ t("web.path.where.title") }}</h2>
    <div class="mt-4 grid gap-3">
      <button type="button" class="choice !p-4" :disabled="busy" @click="emit('test')">
        <span class="min-w-0"><span class="block text-base font-semibold">{{ t("web.path.level.title") }}</span><span class="mt-1 block text-base text-ink-muted">{{ t("web.path.level.intro") }}</span></span>
      </button>
      <button type="button" class="choice !p-4" :disabled="busy" @click="emit('beginner')">
        <span class="min-w-0"><span class="block text-base font-semibold">{{ t("web.path.level.beginner") }}</span><span class="mt-1 block text-base text-ink-muted">{{ t("web.path.where.beginner") }}</span></span>
      </button>
    </div>
  </ClimbCard>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import ClimbCard from "./ClimbCard.vue";

defineProps<{ busy: boolean }>();
const emit = defineEmits<{ test: []; beginner: [] }>();
</script>
