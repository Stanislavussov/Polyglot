<template>
  <!-- Only a learner who has not paid meets an alert and a button; a subscriber is thanked first (Task 91). -->
  <div
    :role="limit.offer === 'upgrade' ? 'alert' : 'status'"
    :class="['flex items-start gap-3 rounded-xl px-4 py-3 text-sm', limit.offer === 'upgrade' ? 'bg-warning-soft text-warning-fg' : 'bg-primary-soft text-primary-soft-fg']"
  >
    <component :is="icon" class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
    <div class="min-w-0 flex-1">
      <p>{{ text }}</p>
      <a v-if="keys.cta && limit.offer === 'upgrade'" href="/plan/" class="btn-primary mt-3">{{ t(keys.cta) }}</a>
      <a v-else-if="keys.cta" href="/plan/" class="inline-flex min-h-11 items-center font-semibold underline">{{ t(keys.cta) }}</a>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Clock, Heart, Sparkles } from "lucide-vue-next";
import { computed } from "vue";
import { formatReset } from "../lib/format";
import { lang, t } from "../lib/i18n";
import { type LimitInfo, limitMessageKeys } from "../lib/limit";

const props = defineProps<{ limit: LimitInfo }>();

const ICONS = { upgrade: Clock, gentle: Heart, rest: Sparkles } as const;

const keys = computed(() => limitMessageKeys(props.limit));
const icon = computed(() => ICONS[props.limit.offer]);
const text = computed(
  () => `${t(keys.value.fact, { time: formatReset(props.limit.resetAt, lang.value) })} ${t(keys.value.tail)}`,
);
</script>
