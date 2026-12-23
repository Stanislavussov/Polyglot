<template>
  <div role="group" aria-labelledby="review-how" class="space-y-3 rounded-2xl bg-primary-soft p-4 text-center">
    <p id="review-how" class="text-base font-semibold text-primary-soft-fg">{{ t("web.review.how") }}</p>
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <button
        v-for="rating in ratings"
        :key="rating.value"
        type="button"
        :class="rating.value === 'again' ? 'btn-secondary !text-danger' : 'btn-secondary'"
        :disabled="busy"
        @click="emit('rate', rating.value)"
      >
        {{ t(rating.label) }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import type { Rating } from "../lib/types";

defineProps<{ ratings: readonly { value: Rating; label: string }[]; busy: boolean }>();
const emit = defineEmits<{ rate: [rating: Rating] }>();
</script>
