import { wordsToLearn } from "@polyglot/core";
import type { FastifyRequest } from "fastify";
import type { WebServices } from "../services.js";
import { learnerZone } from "./learn-shared.js";

/** A game opened from the plan of the day (`learn`) starts with the words the plan asks to learn. */
export async function planWords(
  services: WebServices,
  { learner, query }: FastifyRequest,
  lang: string | undefined,
): Promise<number[]> {
  if (!lang) return [];
  const settings = await services.userRepository.getSettings(learner.id);
  return wordsToLearn(services, learner.id, lang, learnerZone(settings?.timezone, query), new Date());
}
