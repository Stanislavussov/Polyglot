import { cleanTopics, isLearningTopicId, topicOfDay } from "@polyglot/core/learning-topics";
import type { Me } from "../lib/types";
import type { Access } from "./access";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { createQueue } from "./queue";
import type { Toasts } from "./toasts";

/** How the learner studies: by the Path or without it, and about what. A choice shows at once; taken back with a message when it could not be stored. */
export interface StudyWay {
  /** The Path is open to this learner, and they did not choose to study without it. */
  followsPath: () => boolean;
  choosePath: (on: boolean) => Promise<void>;
  /** What the learner wants to get better at. It goes with the Path: without it nothing is picked by topic. */
  topics: () => readonly string[];
  /** The one of the day first. */
  topicsFrom: (now?: Date) => string[];
  chooseTopics: (wanted: readonly string[]) => Promise<void>;
  topicName: (topic: string) => string;
}

export function createStudyWay(ports: {
  access: Pick<Access, "of">;
  api: Pick<Api, "choosePath" | "saveTopics">;
  language: Pick<Language, "t">;
  learner: Pick<Learner, "get" | "change" | "refresh">;
  toasts: Pick<Toasts, "done">;
}): StudyWay {
  const { access, api, language, learner, toasts } = ports;

  function keeper() {
    const queue = createQueue();
    let latest = 0;
    return (shown: Partial<Me>, before: Partial<Me>, send: () => Promise<unknown>, kept?: () => Promise<unknown>) => {
      const { me } = learner.get();
      if (!me) return Promise.resolve();
      learner.change({ ...me, ...shown });
      const turn = ++latest;
      return queue.add(async () => {
        try {
          await send();
        } catch {
          if (turn !== latest) return;
          const now = learner.get().me;
          if (now) learner.change({ ...now, ...before });
          toasts.done(language.t("web.common.error"));
          return;
        }
        if (turn === latest) await kept?.();
      });
    };
  }
  const keepWay = keeper();
  const keepTopics = keeper();

  const followsPath = () => access.of("path") === "ok" && learner.get().me?.learnsByPath !== false;
  const topics = () => (followsPath() ? (learner.get().me?.learningTopics ?? []) : []);

  return {
    followsPath,
    topics,
    topicsFrom(now = new Date()) {
      const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((part) => `${part}`.padStart(2, "0"))
        .join("-");
      const mine = topics();
      const first = topicOfDay(mine, day);
      return first ? [first, ...mine.filter((topic) => topic !== first)] : [];
    },
    topicName: (topic) => (isLearningTopicId(topic) ? language.t(`web.path.topic.${topic}`) : topic),
    choosePath(on) {
      const { me } = learner.get();
      if (!me) return Promise.resolve();
      const { learnsByPath, offersLevelTest, firstSteps } = me;
      const shown = {
        learnsByPath: on,
        // The level is found for the Path: without it nothing asks for the test.
        offersLevelTest: on && offersLevelTest,
        firstSteps: firstSteps && { ...firstSteps, planBegun: true, levelTested: on ? firstSteps.levelTested : null },
      };
      // Whether the level is still to be found only the server knows.
      return keepWay(shown, { learnsByPath, offersLevelTest, firstSteps }, () => api.choosePath(on), learner.refresh);
    },
    chooseTopics(wanted) {
      const learningTopics = cleanTopics(wanted);
      const before = learner.get().me?.learningTopics;
      return keepTopics({ learningTopics }, { learningTopics: before }, () => api.saveTopics(learningTopics));
    },
  };
}
