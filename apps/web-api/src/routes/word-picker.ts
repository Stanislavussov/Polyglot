import {
  eligiblePresetLangs,
  errorFields,
  findSkill,
  generateWordPickSet,
  levelAhead,
  logEvent,
  presetAngle,
  presetTitle,
  rotateTopics,
  type SupportedLang,
  savePickedItem,
  sceneAngle,
  topicAngle,
  topicsInUse,
  type WordPickAngle,
  type WordPickerItem,
  type WordPickerPreset,
  type WordPickerRun,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { type AudioAccess, audioAccess, speak } from "./card-audio.js";
import { learnerSettings, meterCredits } from "./learn-shared.js";

const setLang = z.string().min(2).max(8);
const setBody = z.union([
  z.object({ presetId: z.number().int().positive(), lang: setLang }),
  /** One of the learner's own, as it is stored. */
  z.object({ topic: z.string().min(1).max(200), lang: setLang }),
  /** A skill of the Ascent: the words for its scene. */
  z.object({ skill: z.string().max(16), lang: setLang }),
]);
const idParam = z.object({ id: z.coerce.number().int().positive() });

function langOption(services: WebServices, code: string, lang: SupportedLang) {
  return { code, flag: services.languageCache.getLangFlag(code), name: services.languageCache.getLangName(code, lang) };
}

function presetView(services: WebServices, preset: WordPickerPreset, learningLangs: string[], lang: SupportedLang) {
  return {
    id: preset.id,
    slug: preset.slug,
    title: presetTitle(preset, lang),
    langs: eligiblePresetLangs(preset, learningLangs).map((code) => langOption(services, code, lang)),
  };
}

function setView(
  services: WebServices,
  run: WordPickerRun,
  items: WordPickerItem[],
  lang: SupportedLang,
  audio: AudioAccess,
) {
  return {
    audio,
    run: {
      id: run.id,
      presetId: run.presetId,
      title: run.presetTitle,
      lang: langOption(services, run.langCode, lang),
    },
    items: items.map((item) => ({
      id: item.id,
      word: item.word,
      nativeTranslation: item.nativeTranslation,
      emoji: item.emoji,
      type: item.itemType,
      level: item.level,
      exampleTarget: item.exampleTarget,
      exampleNative: item.exampleNative,
      note: item.note,
      saved: item.savedEntryId !== null,
      entryId: item.savedEntryId,
    })),
  };
}

/** The bot's word picker (`lrn:pick`): angles, a generated set, and saving its items. */
export function wordPickerRoutes(app: FastifyInstance, services: WebServices): void {
  async function offeredTopics(userId: number, learningLangs: string[], lang: SupportedLang) {
    const [presets, lastOpened] = await Promise.all([
      services.wordPickerPresetRepository.findActiveForLangs(learningLangs),
      services.wordPickerRunRepository.findLastOpened(userId),
    ]);
    return rotateTopics(presets, lastOpened, { userId }).map((preset) =>
      presetView(services, preset, learningLangs, lang),
    );
  }

  app.get("/api/word-picker/presets", async (request) => {
    const { settings, lang } = await learnerSettings(services, request.learner);
    const learningLangs = settings?.learningLangs ?? [];
    if (learningLangs.length === 0) return { presets: [], noLanguage: true };
    return { presets: await offeredTopics(request.learner.id, learningLangs, lang), noLanguage: false };
  });

  // "More words" is the same request again: the run history keeps the next set from repeating.
  app.post("/api/word-picker/sets", async (request, reply) => {
    const parsed = setBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const { settings, lang } = await learnerSettings(services, user);
    const wanted = parsed.data;
    const learningLangs = settings?.learningLangs ?? [];
    let angle: WordPickAngle;
    let langs = learningLangs;
    let level: string | undefined;
    if ("skill" in wanted) {
      const found = findSkill(wanted.skill);
      if (!found) return reply.status(404).send({ code: "preset_gone" });
      angle = sceneAngle(found.skill, lang);
      level = found.level;
    } else if ("topic" in wanted) {
      if (!topicsInUse(settings).includes(wanted.topic)) return reply.status(404).send({ code: "preset_gone" });
      angle = topicAngle(wanted.topic, lang);
      // A topic of the Ascent is taken up at the level found there, not at the goal it leads to.
      level = await levelAhead(services, user.id, wanted.lang);
    } else {
      const preset = await services.wordPickerPresetRepository.findById(wanted.presetId);
      if (!preset?.isActive) return reply.status(404).send({ code: "preset_gone" });
      angle = presetAngle(preset, lang);
      langs = eligiblePresetLangs(preset, learningLangs);
    }
    if (!langs.includes(wanted.lang)) return reply.status(422).send({ code: "no_language" });

    const creditCost = await meterCredits(services, user, reply, "wordPick");
    if (creditCost === null) return reply;

    const outcome = await generateWordPickSet(services, {
      userId: user.id,
      plan: user.subscriptionPlan,
      angle,
      langCode: wanted.lang,
      level,
      creditCost,
    });
    if (outcome.status === "failed") {
      logEvent(
        "word_pick.failed",
        { presetId: angle.presetId, channel: "web", ...errorFields(outcome.error) },
        "error",
      );
      return reply.status(502).send({ code: "pick_failed" });
    }
    if (outcome.status === "empty") {
      // An exhausted angle hands back the other angles, never itself: offering it again only invites a second billed call.
      const others = await offeredTopics(user.id, learningLangs, lang);
      return { status: "empty", others: others.filter((other) => other.id !== angle.presetId) };
    }
    const audio = await audioAccess(services, user);
    return { status: "generated", ...setView(services, outcome.run, outcome.items, lang, audio) };
  });

  async function ownItem(user: { id: number }, id: number) {
    const item = await services.wordPickerRunRepository.findItemById(id);
    const run = item ? await services.wordPickerRunRepository.findRunById(item.runId) : null;
    return item && run && run.userId === user.id ? { item, run } : null;
  }

  // The entry id lets the card remove and restore the word exactly as the translate card does.
  app.post("/api/word-picker/items/:id/save", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const owned = await ownItem(user, params.data.id);
    if (!owned) return reply.status(404).send({ code: "stale" });
    const { item, run } = owned;
    if (item.savedEntryId) return { saved: 0, alreadySaved: true, entryId: item.savedEntryId };
    const sourceLang = services.languageCache.getLang(run.langCode);
    if (!sourceLang) return reply.status(404).send({ code: "stale" });
    const entryId = await savePickedItem(services, user.id, run, item, sourceLang.id, { plan: user.subscriptionPlan });
    return { saved: 1, alreadySaved: false, entryId };
  });

  // Speaks before saving: the word comes from the stored item, so no client text reaches the TTS bill.
  app.get("/api/word-picker/items/:id/audio", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const owned = await ownItem(request.learner, params.data.id);
    if (!owned) return reply.status(404).send({ code: "not_found" });
    return speak(services, request.learner, reply, owned.run.langCode, owned.item.word);
  });

  app.post("/api/word-picker/runs/:id/save-all", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const run = await services.wordPickerRunRepository.findRunById(params.data.id);
    if (!run || run.userId !== user.id) return reply.status(404).send({ code: "stale" });
    const sourceLang = services.languageCache.getLang(run.langCode);
    if (!sourceLang) return reply.status(404).send({ code: "stale" });
    const unsaved = await services.wordPickerRunRepository.findUnsavedItemsByRun(run.id);
    const entries: { itemId: number; entryId: number }[] = [];
    for (const item of unsaved) {
      const entryId = await savePickedItem(services, user.id, run, item, sourceLang.id, {
        plan: user.subscriptionPlan,
      });
      entries.push({ itemId: item.id, entryId });
    }
    return { saved: unsaved.length, alreadySaved: false, entries };
  });
}
