<template>
  <!-- What the words, the phrases and the examples will be about. Nothing has to be chosen: the button leads on either way. -->
  <article class="card" aria-labelledby="path-topics">
    <h2 id="path-topics" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.path.topics.title") }}</h2>
    <p id="path-topics-text" class="mt-2 text-base">{{ t("web.path.topics.text") }}</p>
    <div class="mt-5 flex flex-wrap gap-2" role="group" aria-labelledby="path-topics" aria-describedby="path-topics-text">
      <ToggleChip v-for="topic in offered" :key="topic" :pressed="myTopics.includes(topic)" :disabled="full && !myTopics.includes(topic)" class="max-w-full" @click="toggle(topic)">
        <span class="min-w-0 break-words">{{ topicName(topic) }}</span>
      </ToggleChip>
    </div>
    <form class="mt-6" @submit.prevent="add">
      <label for="path-own-topic" class="mb-2 block text-sm font-medium">{{ t("web.path.topics.own") }}</label>
      <div class="flex flex-wrap gap-2">
        <input id="path-own-topic" v-model="typed" type="text" class="field !w-auto min-w-48 flex-1" :maxlength="MAX_TOPIC_CHARS" :placeholder="t('web.path.topics.example')" :disabled="full" autocomplete="off" enterkeyhint="done" />
        <button type="submit" class="btn-secondary" :disabled="full || !typed.trim()"><Plus class="size-5" aria-hidden="true" />{{ t("web.friends.add") }}</button>
      </div>
    </form>
    <div class="page-action mt-6 flex">
      <button type="button" class="btn-primary" @click="leave">{{ t(settingOut ? "web.path.result.next" : "web.common.done") }}</button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { cleanTopic, LEARNING_TOPIC_IDS, MAX_LEARNING_TOPICS, MAX_TOPIC_CHARS } from "@polyglot/core/learning-topics";
import { Plus } from "lucide-vue-next";
import { computed, ref } from "vue";
import { t } from "../vue/i18n";
import { client } from "../vue/client";
import ToggleChip from "./ToggleChip.vue";

/** `settingOut`: a screen of the way in, before the first plan. */
defineProps<{ settingOut: boolean }>();
const emit = defineEmits<{ next: [] }>();

const { chooseTopics, topicName } = client.studyWay;
const myTopics = computed(client.studyWay.topics);

const typed = ref("");
/** Kept in view when switched off, so a slip of the finger does not cost the words typed. */
const written = ref<string[]>([]);
const offered = computed(() => [...new Set<string>([...LEARNING_TOPIC_IDS, ...written.value, ...myTopics.value])]);
const full = computed(() => myTopics.value.length >= MAX_LEARNING_TOPICS);

function toggle(topic: string): void {
  const on = myTopics.value.includes(topic);
  if (on) written.value = [...written.value, topic];
  void chooseTopics(on ? myTopics.value.filter((item) => item !== topic) : [...myTopics.value, topic]);
}

function add(): void {
  const topic = cleanTopic(typed.value);
  typed.value = "";
  if (!topic || full.value) return;
  const same = (name: string) => name.toLowerCase() === topic.toLowerCase();
  // Typed by the name of one already offered: that one is meant.
  const known = offered.value.find((item) => same(item) || same(topicName(item)));
  if (known && myTopics.value.includes(known)) return;
  void chooseTopics([...myTopics.value, known ?? topic]);
}

/** Words typed and not added were meant to be. */
function leave(): void {
  add();
  emit("next");
}
</script>
