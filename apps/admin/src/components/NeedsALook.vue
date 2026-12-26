<template>
  <section class="mt-8">
    <h2 class="text-lg font-semibold text-gray-900">Needs a look</h2>
    <p v-if="!done" class="mt-2 text-sm text-gray-600">Loading...</p>
    <p v-else-if="looks.length === 0 && unknown.length === 0" class="mt-2 text-sm text-gray-600">
      Nothing: no open reports, no unsent release notes, and the AI key is in order.
    </p>
    <ul v-if="looks.length > 0" class="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
      <li v-for="look in looks" :key="look.href" class="flex items-center justify-between gap-4 px-4 py-3">
        <span class="text-sm text-gray-900">{{ look.text }}</span>
        <a
          :href="look.href"
          class="shrink-0 rounded text-sm font-medium text-indigo-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          :aria-label="`${look.action}: ${look.text}`"
        >
          {{ look.action }}
        </a>
      </li>
    </ul>
    <AlertMessage v-if="unknown.length > 0" class="mt-3">Could not check: {{ unknown.join(", ") }}.</AlertMessage>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { openRouter, releaseNotes, reportedIssues } from "../lib/api";
import { keyLook, type Look, notesLook, reportsLook } from "../lib/needs-a-look";
import AlertMessage from "./ui/AlertMessage.vue";

const CHECKS: readonly { name: string; look: () => Promise<Look | null> }[] = [
  { name: "reports", look: async () => reportsLook((await reportedIssues.list(1, 1, "open")).total) },
  { name: "release notes", look: async () => notesLook((await releaseNotes.list()).notes.length) },
  { name: "the OpenRouter key", look: async () => keyLook(await openRouter.key()) },
];

const looks = ref<Look[]>([]);
/** A failed check is named: silence would read as "all is well". */
const unknown = ref<string[]>([]);
const done = ref(false);

onMounted(async () => {
  const answers = await Promise.allSettled(CHECKS.map(({ look }) => look()));
  looks.value = answers.flatMap((answer) => (answer.status === "fulfilled" && answer.value ? [answer.value] : []));
  unknown.value = CHECKS.filter((_, index) => answers[index]?.status === "rejected").map(({ name }) => name);
  done.value = true;
});
</script>
