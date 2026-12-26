import { findStarterWord, type StarterWord, saveStarterWord, type User } from "@polyglot/core";
import { z } from "zod";
import type { WebServices } from "../services.js";

const starterSchema = z.object({ id: z.string().min(1).max(60), language: z.string().min(2).max(8) });

interface NamedStarter {
  word: StarterWord;
  learningLang: string;
  nativeLang: string;
}

/** The client names a ready-made word; its text always comes from the set, so nobody speaks or saves free text here. */
export async function namedStarter(
  services: WebServices,
  userId: number,
  named: unknown,
): Promise<NamedStarter | null> {
  const parsed = starterSchema.safeParse(named);
  const settings = parsed.success ? await services.userRepository.getSettings(userId) : null;
  if (!parsed.success || !settings?.learningLangs.includes(parsed.data.language)) return null;
  const { language: learningLang, id } = parsed.data;
  const word = findStarterWord(id, learningLang, settings.nativeLang);
  return word && { word, learningLang, nativeLang: settings.nativeLang };
}

/** Into the learner's dictionary, saved once however often it is asked for. */
export async function saveNamedStarter(
  services: WebServices,
  user: User,
  body: unknown,
): Promise<{ entryId: number; language: string } | null> {
  const named = await namedStarter(services, user.id, body);
  if (!named) return null;
  const entryId = await saveStarterWord(services, { ...named, userId: user.id, plan: user.subscriptionPlan });
  return entryId ? { entryId, language: named.learningLang } : null;
}
