<template>
  <div>
    <h1 class="text-2xl font-bold text-gray-900">Grammar lessons</h1>
    <p class="mt-1 text-sm text-gray-500">
      Hide takes a topic or one question from learners at once. A hidden question gives its place to a spare one. A new version of the text shows again.
    </p>
    <AlertMessage v-if="error" class="mt-4">{{ error }}</AlertMessage>
    <p v-if="loading" class="mt-6 text-sm text-gray-400">Loading...</p>
    <p v-else-if="topics.length === 0" class="mt-6 text-sm text-gray-400">No lessons in the database yet</p>
    <details v-for="topic in topics" :key="topic.id" class="mt-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <summary class="cursor-pointer text-sm font-medium text-gray-900">
        {{ topic.title }} <span class="font-mono text-xs text-gray-500">{{ topic.id }}</span> — {{ STATE[topic.state] }}<template v-if="hiddenIn(topic)">, {{ hiddenIn(topic) }} questions hidden</template>
      </summary>
      <AppButton variant="link" class="mt-2" @click="toggle({ ref: topic.id, hash: topic.hash }, topic.state !== 'hidden')">
        {{ topic.state === "hidden" ? "Show the topic" : "Hide the topic" }}
      </AppButton>
      <ul class="mt-2 divide-y divide-gray-100">
        <li v-for="item in topic.exercises" :key="item.ref" class="flex items-start gap-3 py-2 text-sm">
          <span class="w-20 shrink-0 font-mono text-xs text-gray-500">{{ item.ref.split("#")[1] }}</span>
          <span class="min-w-0 flex-1" :class="{ 'text-gray-400': item.hidden }">{{ item.text }} <b>{{ item.answer }}</b><template v-if="item.hidden"> (hidden)</template></span>
          <AppButton variant="link" @click="toggle(item, !item.hidden)">{{ item.hidden ? "Show" : "Hide" }}</AppButton>
        </li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { type StudyTopic, studyContent } from "../lib/api";
import AlertMessage from "./ui/AlertMessage.vue";
import AppButton from "./ui/AppButton.vue";

const STATE: Record<StudyTopic["state"], string> = {
  checked: "testers only, no native reader yet",
  "native-read": "open",
  hidden: "hidden",
};
const topics = ref<StudyTopic[]>([]);
const loading = ref(true);
const error = ref("");
const hiddenIn = (topic: StudyTopic): number => topic.exercises.filter(({ hidden }) => hidden).length;

async function attempt(work: () => Promise<unknown>): Promise<void> {
  error.value = "";
  try {
    await work();
    topics.value = await studyContent.list();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Something went wrong";
  } finally {
    loading.value = false;
  }
}
const toggle = (item: { ref: string; hash: string }, hidden: boolean): Promise<void> => attempt(() => studyContent.setHidden(item, hidden));

onMounted(() => attempt(async () => undefined));
</script>
