import {
  type CardFrontFields,
  entryStageUp,
  localDayOf,
  logEvent,
  nextSessionCard,
  orderRecordEntries,
  type SrsDueVocabularyCard,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { cardAudio, languageOrder } from "./card-audio.js";
import { toDictionaryDetail } from "./dictionary.js";
import { learnerSettings, learnerZone } from "./learn-shared.js";
import { rateWord } from "./rate-word.js";

// The entries this browser session has shown: the server keeps no deck between requests.
const MAX_SEEN = 200;
const seenSchema = z.array(z.number().int().positive()).max(MAX_SEEN).default([]);
// Reviews only this dictionary's words; without it, every word.
const dictionarySchema = z.coerce.number().int().positive().max(2_147_483_647).optional();
/** Of the day's plan: goes with `unlearnt` or `learnt`. */
const deckLang = z.string().min(2).max(8).optional();
/** A day gone by on the Path, gone through again: goes with `lang`. */
const deckDay = z.iso.date().optional();
const rateSchema = z.object({
  rating: z.enum(["again", "hard", "good", "easy"]),
  seen: seenSchema,
  dictionary: dictionarySchema,
  unlearnt: z.boolean().optional(),
  learnt: z.boolean().optional(),
  lang: deckLang,
  day: deckDay,
});
const nextQuerySchema = z.object({
  seen: z
    .string()
    .optional()
    .transform((raw) => (raw ? raw.split(",").map(Number) : [])),
  dictionary: dictionarySchema,
  /** Only words never answered right yet: the learning of a day on the Path. */
  unlearnt: z.literal("1").optional(),
  /** Only due words answered right before: the repeating of a day on the Path counts no others. */
  learnt: z.literal("1").optional(),
  lang: deckLang,
  day: deckDay,
});
/** Which words to deal: of one dictionary, or those of a day on the Path, in the language of its plan. */
interface Deck {
  dictionary?: number;
  unlearnt?: boolean;
  learnt?: boolean;
  lang?: string;
  day?: { key: string; zone: string };
}
/** Enough rows to fill a session past words shown in several languages, as the bot's overshoot. */
const CANDIDATES_PER_CARD = 4;
const paramsSchema = z.object({ entryId: z.coerce.number().int().positive() });

/**
 * The hidden-answer side, as the bot's `renderCardFront` builds it: the citation
 * headword plus only the recall aids the user's card settings switch on.
 */
function cardFront(detail: ReturnType<typeof toDictionaryDetail>, recallHint: string | null, fields: CardFrontFields) {
  const usage = detail.sourceUsage;
  return {
    headword: usage?.headword?.trim() ? usage.headword : detail.original,
    synonyms: fields.synonyms ? (usage?.synonyms ?? []) : [],
    example: fields.example ? (usage?.examples[0]?.target ?? null) : null,
    hint: fields.hint ? recallHint?.trim() || null : null,
    // Whether the word has each aid at all, independent of the settings: an aid it lacks cannot be switched on.
    available: {
      hint: Boolean(recallHint?.trim()),
      synonyms: (usage?.synonyms.length ?? 0) > 0,
      example: Boolean(usage?.examples[0]?.target),
    },
  };
}

// Learners read the synonyms switch as "never show them", so it also clears the answer side, not only the front.
function withoutSynonyms(detail: ReturnType<typeof toDictionaryDetail>): ReturnType<typeof toDictionaryDetail> {
  return {
    ...detail,
    sourceUsage: detail.sourceUsage ? { ...detail.sourceUsage, synonyms: [] } : null,
    details: detail.details.map((d) => ({ ...d, synonyms: [] })),
  };
}

/** The answer is the saved word exactly as the dictionary shows it, as on the bot's flipped card. */
async function toReviewCard(
  services: WebServices,
  user: User,
  head: Pick<SrsDueVocabularyCard, "entryId">,
  ahead: boolean,
) {
  const entry = await services.vocabularyRepository.findById(head.entryId);
  if (!entry) return null;
  const [order, fields] = await Promise.all([
    languageOrder(services, user.id),
    services.cardTemplateRepository.getFields(user.id),
  ]);
  const full = toDictionaryDetail(services, entry);
  const detail = fields.synonyms ? full : withoutSynonyms(full);
  const byLang = Object.fromEntries(detail.details.map((d) => [d.lang, d]));
  return {
    entryId: entry.id,
    ahead,
    // Built from the full detail: `available` must still see the synonyms the setting hides.
    front: cardFront(full, entry.sourceUsage?.recallHint ?? null, fields),
    detail: { ...detail, details: orderRecordEntries(byLang, order).map(([, d]) => d) },
    audio: await cardAudio(services, user, entry, order),
  };
}

/**
 * Stateless "next card": due cards first, then practice-ahead ones, skipping the words
 * this session has already shown and ending after one session's worth, as the bot's deck.
 */
async function nextCard(
  services: WebServices,
  user: User,
  seen: readonly number[],
  { dictionary: dictionaryId, unlearnt, learnt, lang, day }: Deck,
) {
  const now = new Date();
  if (day && lang) {
    const cards = await services.vocabularyRepository.findStudiedCards(user.id, localDayOf(day.zone, day.key), lang);
    const isDue = ({ srsDueDate }: SrsDueVocabularyCard) => srsDueDate !== null && srsDueDate <= now;
    // The whole day, not a session of a set length: it ends when its words do.
    const rest = cards.filter((card) => !isDue(card));
    const head = nextSessionCard(cards.filter(isDue), rest, seen, MAX_SEEN);
    return {
      card: head ? await toReviewCard(services, user, head, head.ahead) : null,
      dueCount: await services.vocabularyRepository.countDueForSrs(user.id, now),
      dictionary: null,
    };
  }
  const { flashcardLimit } = await services.settings.getDictionaryConfig();
  const candidates = (flashcardLimit + seen.length) * CANDIDATES_PER_CARD;
  const words = () => {
    if (unlearnt) return services.vocabularyRepository.findUnlearnt(user.id, candidates, lang);
    if (learnt) return services.vocabularyRepository.findDueLearnt(user.id, now, candidates, lang);
    return services.vocabularyRepository.findDueForSrs(user.id, now, candidates, dictionaryId);
  };
  const [due, ahead, dueCount, dictionary] = await Promise.all([
    words(),
    unlearnt || learnt ? [] : services.vocabularyRepository.findAheadForSrs(user.id, now, candidates, dictionaryId),
    services.vocabularyRepository.countDueForSrs(user.id, now, dictionaryId),
    dictionaryId ? services.vocabularyDictionaryRepository.findOwnedById(user.id, dictionaryId) : null,
  ]);
  const head = nextSessionCard(due, ahead, seen, flashcardLimit);
  return {
    card: head ? await toReviewCard(services, user, head, head.ahead) : null,
    dueCount,
    dictionary: dictionary && { name: dictionary.name, icon: dictionary.icon },
  };
}

export function reviewRoutes(app: FastifyInstance, services: WebServices): void {
  async function dayAsked(user: User, key: string | undefined, query: unknown): Promise<Deck["day"]> {
    if (!key) return undefined;
    const { settings } = await learnerSettings(services, user);
    return { key, zone: learnerZone(settings?.timezone, query) };
  }

  app.get("/api/review/next", async (request, reply) => {
    const query = nextQuerySchema.safeParse(request.query);
    const seen = query.success ? seenSchema.safeParse(query.data.seen) : null;
    if (!seen?.success) return reply.status(400).send({ code: "invalid_seen" });
    return nextCard(services, request.learner, seen.data, {
      dictionary: query.data?.dictionary,
      unlearnt: query.data?.unlearnt === "1",
      learnt: query.data?.learnt === "1",
      lang: query.data?.lang,
      day: await dayAsked(request.learner, query.data?.day, request.query),
    });
  });

  // "Review this word now" from the dictionary: the card the deck would draw for it.
  app.get("/api/review/card/:entryId", async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_entry" });
    const user = request.learner;
    const row = await services.vocabularyRepository.findEntrySrsCard(user.id, params.data.entryId);
    const card = row ? await toReviewCard(services, user, row, false) : null;
    if (!card) return reply.status(404).send({ code: "not_found" });
    return { card, dueCount: await services.vocabularyRepository.countDueForSrs(user.id, new Date()) };
  });

  app.post("/api/review/:entryId", async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    const body = rateSchema.safeParse(request.body);
    if (!params.success || !body.success) return reply.status(400).send({ code: "invalid_rating" });
    const user = request.learner;

    const written = await rateWord(services, user.id, params.data.entryId, body.data.rating, "web");
    if (!written) return reply.status(404).send({ code: "not_found" });
    const day = await dayAsked(user, body.data.day, request.query);
    const stageUp = entryStageUp(body.data.rating, written.values());
    logEvent("web.card_rated", {
      entryId: params.data.entryId,
      rating: body.data.rating,
      scheduled: written.size,
      stageUp,
    });
    return { ...(await nextCard(services, user, body.data.seen, { ...body.data, day })), stageUp };
  });
}
