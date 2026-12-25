<template>
  <div role="group" aria-labelledby="review-how" class="rating-bar page-action">
    <p id="review-how" class="rating-question">{{ t("web.review.how") }}</p>
    <div class="rating-grades">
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
