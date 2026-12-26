import { cleanTopics, isLearningTopicId, topicOfDay } from "@polyglot/core/learning-topics";
import { computed } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { me } from "../vue/me";
import { toast } from "../vue/toast";
import { followsPath } from "./path-choice";

/** What the learner wants to get better at. It goes with the Path: without it nothing is picked by topic. */
export const myTopics = computed(() => (followsPath.value ? (me.value?.learningTopics ?? []) : []));

export function topicName(topic: string): string {
  return isLearningTopicId(topic) ? t(`web.path.topic.${topic}`) : topic;
}

/** The learner's topics, the one of the day first. */
export function topicsFrom(now = new Date()): string[] {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => `${part}`.padStart(2, "0"))
    .join("-");
  const first = topicOfDay(myTopics.value, day);
  return first ? [first, ...myTopics.value.filter((topic) => topic !== first)] : [];
}

let sending: Promise<unknown> = Promise.resolve();
let latest = 0;

/** Shown at once; taken back with a message when it could not be stored. */
export function chooseTopics(wanted: readonly string[]): Promise<void> {
  const learner = me.value;
  if (!learner) return Promise.resolve();
  const before = learner.learningTopics;
  const topics = cleanTopics(wanted);
  me.value = { ...learner, learningTopics: topics };
  const turn = ++latest;
  const save = sending.then(async () => {
    try {
      await api.saveTopics(topics);
    } catch {
      if (turn !== latest) return;
      if (me.value) me.value = { ...me.value, learningTopics: before };
      toast(t("web.common.error"));
    }
  });
  sending = save;
  return save;
}
