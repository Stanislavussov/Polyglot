import { type SupportedLang, t } from "../i18n/index.js";
import { isLearningTopicId } from "./learning-topics.js";

/** Apart from the rules, which the web app loads without the texts of every language. */
export function topicTitle(topic: string, lang: SupportedLang): string {
  return isLearningTopicId(topic) ? t(`web.path.topic.${topic}`, lang) : topic;
}
