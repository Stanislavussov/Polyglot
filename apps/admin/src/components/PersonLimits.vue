<template>
  <AlertMessage v-if="error">{{ error }}</AlertMessage>
  <p v-else-if="!limits" class="text-sm text-gray-600">Loading...</p>
  <div v-else>
    <ul class="grid gap-x-8 gap-y-3 sm:grid-cols-2">
      <li v-for="line in limits.lines" :key="line.id">
        <p class="flex flex-wrap justify-between gap-x-3 text-sm">
          <span class="font-medium text-gray-900">{{ line.name }}</span>
          <span class="tabular-nums" :class="TEXT[line.state]">{{ line.text }}</span>
        </p>
        <div v-if="line.bar !== null" class="mt-1 h-2 rounded bg-gray-200" aria-hidden="true">
          <div class="h-full rounded" :class="BAR[line.state]" :style="{ width: `${line.bar * 100}%` }" />
        </div>
      </li>
    </ul>
    <p v-if="limits.closed.length > 0" class="mt-4 text-sm text-gray-600">
      <span class="font-medium text-gray-900">No access:</span> {{ limits.closed.join(", ") }}.
    </p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { peopleSpending } from "../lib/api";
import { type LimitLine, limitLines } from "../lib/people-spending";
import AlertMessage from "./ui/AlertMessage.vue";

const props = defineProps<{ userId: number }>();

const TEXT: Record<LimitLine["state"], string> = {
  ok: "text-gray-600",
  nearly: "text-amber-800",
  spent: "font-medium text-red-700",
};
const BAR: Record<LimitLine["state"], string> = { ok: "bg-indigo-600", nearly: "bg-amber-500", spent: "bg-red-600" };

const limits = ref<ReturnType<typeof limitLines> | null>(null);
const error = ref("");

onMounted(async () => {
  try {
    limits.value = limitLines(await peopleSpending.limits(props.userId));
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Failed to load the limits";
  }
});
</script>
