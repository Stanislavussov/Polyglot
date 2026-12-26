import {
  learningPathRepository,
  notificationDeliveryRepository,
  pathJournalRepository,
  placementRepository,
  progressRepository,
  userRepository,
  vocabularyRepository,
} from "@polyglot/adapter-db";
import {
  defaultFeatureAccess,
  FEATURE_KEYS,
  type FeatureAccessPort,
  isSupported,
  localDayBounds,
  type StudyCall,
  type SupportedLang,
  safeTimezone,
  studyCall,
  t,
  type UserLanguageSettings,
} from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import { esc } from "../renderers/card-sections.js";
import { appendSettingsRow } from "./notification.formatter.js";
import type { WebPushMessage } from "./web-push.formatter.js";

/** With the language called to: the page would open on the one last looked at there. */
const planPage = ({ lang }: StudyCall) => `/path/?lang=${lang}`;

/** What the call needs from the outside; without a site to open there is nothing to call to. */
export interface StudyCallOptions {
  featureAccess?: FeatureAccessPort;
  /** `https://…` without a trailing slash. */
  webAppOrigin: string;
}

function taskLines({ tasks, scene }: StudyCall, lang: SupportedLang): string[] {
  return tasks.map(({ id, count, target }) => {
    const line = t(`web.path.task.${id}`, lang, { count, target });
    return id === "practice" && scene ? `${line}: ${scene}` : line;
  });
}

export function formatStudyCall(call: StudyCall, lang: SupportedLang): string {
  const lines = taskLines(call, lang).map((line) => `▫️ ${esc(line)}`);
  return `⛰ <b>${esc(t("studyCallTitle", lang))}</b>\n\n${lines.join("\n")}`;
}

export function formatStudyCallPush(call: StudyCall, lang: SupportedLang): WebPushMessage {
  return {
    title: t("studyCallTitle", lang),
    body: taskLines(call, lang).join("\n"),
    url: planPage(call),
    tag: "polyglot-study",
  };
}

export function buildStudyCallKeyboard(call: StudyCall, lang: SupportedLang, webAppOrigin: string): InlineKeyboard {
  return appendSettingsRow(
    new InlineKeyboard().url(t("web.path.open", lang), `${webAppOrigin}${planPage(call)}`),
    lang,
  );
}

/** Today's call for this learner; null when they are neither on the Ascent nor on a short route, are done for today or were called already. */
export async function findStudyCall(
  userId: number,
  featureAccess: FeatureAccessPort = defaultFeatureAccess,
  now: Date = new Date(),
): Promise<{ call: StudyCall; settings: UserLanguageSettings; lang: SupportedLang } | null> {
  const [user, settings] = await Promise.all([userRepository.findById(userId), userRepository.getSettings(userId)]);
  if (!user || !settings || settings.learnsByPath === false) return null;
  const features = await featureAccess.listFeatures(user);
  const ascent = features.has(FEATURE_KEYS.path);
  // A short route is always a choice of theirs, so whoever made none costs no more reads.
  if (!ascent && !(settings.learnsByPath && features.has(FEATURE_KEYS.shortRoute))) return null;
  const timezone = safeTimezone(settings.timezone);
  if (await notificationDeliveryRepository.sentSince(userId, "study_call", localDayBounds(timezone, now).start)) {
    return null;
  }
  const lang = isSupported(settings.interfaceLang) ? settings.interfaceLang : "en";
  const call = await studyCall(
    {
      learningPathRepository,
      pathJournalRepository,
      placementRepository,
      progressRepository,
      userRepository,
      vocabularyRepository,
    },
    userId,
    { ...settings, timezone, interfaceLang: lang },
    { scenes: features.has(FEATURE_KEYS.mentor), ascent, now },
  );
  return call && { call, settings, lang };
}
