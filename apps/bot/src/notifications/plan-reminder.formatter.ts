import { isLearningTopicId, type StudyReminder, type SupportedLang, t } from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import { esc } from "../renderers/card-sections.js";
import { NOTIF_SETTINGS_CALLBACK } from "./notification.formatter.js";
import type { WebPushMessage } from "./web-push.formatter.js";

const PLAN_PAGE = "/path/";

const tasksOf = ({ tasks }: StudyReminder, lang: SupportedLang): string[] =>
  tasks.map((id) => t(`planReminder.${id}`, lang));

function topicLine({ topic }: StudyReminder, lang: SupportedLang): string[] {
  if (!topic) return [];
  const name = isLearningTopicId(topic) ? t(`web.path.topic.${topic}`, lang) : topic;
  return [t("web.path.topics.today", lang, { topic: name })];
}

export function formatPlanReminder(reminder: StudyReminder, lang: SupportedLang): string {
  return [
    `<b>${t("planReminder.title", lang)}</b>`,
    "",
    `${t("web.path.today", lang)}:`,
    ...tasksOf(reminder, lang).map((task) => `• ${task}`),
    ...topicLine(reminder, lang).map((line) => `\n${esc(line)}`),
  ].join("\n");
}

export function buildPlanReminderKeyboard(lang: SupportedLang, webAppOrigin: string): InlineKeyboard {
  return new InlineKeyboard()
    .url(t("planReminder.open", lang), `${webAppOrigin}${PLAN_PAGE}`)
    .row()
    .text(t("notifSettingsButton", lang), NOTIF_SETTINGS_CALLBACK);
}

export function formatPlanReminderPush(reminder: StudyReminder, lang: SupportedLang): WebPushMessage {
  return {
    title: t("planReminder.title", lang),
    body: [tasksOf(reminder, lang).join(", "), ...topicLine(reminder, lang)].join("\n"),
    url: PLAN_PAGE,
    tag: "polyglot-plan",
  };
}
