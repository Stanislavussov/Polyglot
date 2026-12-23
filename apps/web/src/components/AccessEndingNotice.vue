<template>
  <!-- Said once, by the site only to people the bot could not tell. Closed, it never comes back. -->
  <div class="mt-8 flex items-start gap-2 rounded-2xl bg-primary-soft py-1 pl-4 pr-1 text-sm text-primary-soft-fg">
    <p class="min-w-0 flex-1 py-2">
      {{ t("web.promo.kept") }}
      {{ t("web.promo.ending", { date: longDate(ending.expiresAt), features: featureNames(ending.features), uses: ending.uses }) }}
      <a v-if="ending.planLabel" href="/plan/" class="underline underline-offset-4">{{ t("web.promo.keepWithPlan", { plan: ending.planLabel }) }}</a>
    </p>
    <button
      type="button"
      class="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface"
      :aria-label="t('web.push.noticeClose')"
      @click="emit('close')"
    >
      <X class="size-4" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { t } from "../lib/i18n";
import { longDate } from "../lib/long-date";
import { featureNames } from "../lib/promo";
import type { AccessEnding } from "../lib/types";

defineProps<{ ending: AccessEnding }>();
const emit = defineEmits<{ close: [] }>();
</script>
