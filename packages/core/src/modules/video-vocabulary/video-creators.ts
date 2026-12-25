import type { FoundVideo, VideoSearchPort } from "../../ports/video-search.port.js";
import type { VideoVocabularyRepository } from "../../ports/video-vocabulary.repository.js";

export const VIDEO_CREATOR_GROUPS = ["talk", "streamers", "news"] as const;
export type VideoCreatorGroupId = (typeof VIDEO_CREATOR_GROUPS)[number];

export interface VideoCreator {
  id: string;
  /** How the creator is known; also what the search runs on. */
  name: string;
}

export interface VideoCreatorGroup {
  group: VideoCreatorGroupId;
  creators: readonly VideoCreator[];
}

function creators(...names: string[]): VideoCreator[] {
  return names.map((name) => ({
    id: name
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, ""),
    name,
  }));
}

/**
 * Popular native-speaking creators per learning language, picked so learners of every
 * taste find someone: talk shows and podcasts, streamers and bloggers, journalists.
 *
 * Kazakh is absent for the reason `video-suggestions.ts` gives: YouTube has no Kazakh
 * speech recognition, so a Kazakh video's captions arrive as Russian or Turkish.
 */
const CREATORS: Readonly<Record<string, readonly VideoCreatorGroup[]>> = {
  en: [
    { group: "talk", creators: creators("The Diary Of A CEO", "Huberman Lab", "Conan O'Brien Needs A Friend") },
    { group: "streamers", creators: creators("Ludwig", "Pokimane", "Valkyrae") },
    { group: "news", creators: creators("Johnny Harris", "Cleo Abram", "Vox") },
  ],
  ru: [
    { group: "talk", creators: creators("Вписка", "Что было дальше", "Ирина Шихман А поговорить") },
    { group: "streamers", creators: creators("Братишкин", "Evelone", "Бустер") },
    { group: "news", creators: creators("Редакция Пивоваров", "Илья Варламов", "Арзамас") },
  ],
  cs: [
    { group: "talk", creators: creators("Show Jana Krause", "DVTV") },
    { group: "streamers", creators: creators("Agraelus", "Herdyn", "Kovy", "Jirka Král") },
    { group: "news", creators: creators("Seznam Zprávy", "ČT24") },
  ],
  de: [
    { group: "talk", creators: creators("Hotel Matze", "Gemischtes Hack") },
    { group: "streamers", creators: creators("Gronkh", "Papaplatte", "Knossi") },
    { group: "news", creators: creators("maiLab", "Y-Kollektiv", "STRG_F", "Tagesschau") },
  ],
  fr: [
    { group: "talk", creators: creators("Legend", "Popcorn Domingo", "Konbini") },
    { group: "streamers", creators: creators("Squeezie", "ZeratoR", "Amixem") },
    { group: "news", creators: creators("HugoDécrypte", "Le Monde", "Brut") },
  ],
  es: [
    { group: "talk", creators: creators("The Wild Project", "La Pija y la Quinqui") },
    { group: "streamers", creators: creators("Ibai", "AuronPlay", "TheGrefg", "ElRubius") },
    { group: "news", creators: creators("VisualPolitik", "El País", "RTVE Noticias") },
  ],
  it: [
    { group: "talk", creators: creators("Muschio Selvaggio", "BSMT Gianluca Gazzoli") },
    { group: "streamers", creators: creators("Favij", "St3pNy", "Dario Moccia") },
    { group: "news", creators: creators("Breaking Italy", "Geopop", "Fanpage.it") },
  ],
  // Brazilian Portuguese, matching the curated starter videos.
  pt: [
    { group: "talk", creators: creators("Flow Podcast", "Podpah", "Inteligência Ltda") },
    { group: "streamers", creators: creators("Casimiro", "Gaules", "Alanzoka") },
    { group: "news", creators: creators("BBC News Brasil", "Manual do Mundo", "Meteoro Brasil") },
  ],
  uk: [
    { group: "talk", creators: creators("Загін Кіноманів", "Ukraїner", "Світ навиворіт") },
    { group: "news", creators: creators("Суспільне Новини", "BBC News Україна", "Телебачення Торонто") },
  ],
  pl: [
    { group: "talk", creators: creators("Imponderabilia", "Kuba Wojewódzki") },
    { group: "streamers", creators: creators("Friz", "Izak", "Blowek") },
    { group: "news", creators: creators("Kanał Zero", "TVN24", "Polsat News") },
  ],
};

// Full episodes are the point: the phrase target is tuned for 30 min – 2 h
// (`computePhraseTarget`), and a 20-minute clip yields too few phrases. Past 2 hours the
// whole transcript in one AI request gets slow and costly.
const MIN_DURATION_SECONDS = 20 * 60;
const MAX_DURATION_SECONDS = 2 * 60 * 60;
export const MAX_FOUND_VIDEOS = 10;

/** Creators on offer for a learning language, by audience; empty when it has none. */
export function getVideoCreatorGroups(lang: string): readonly VideoCreatorGroup[] {
  return CREATORS[lang] ?? [];
}

export function getVideoCreatorLanguages(): readonly string[] {
  return Object.keys(CREATORS);
}

export type VideoSearchRequest = { creator: string } | { query: string };

function findCreator(lang: string, id: string): VideoCreator | null {
  for (const group of getVideoCreatorGroups(lang)) {
    const creator = group.creators.find((candidate) => candidate.id === id);
    if (creator) return creator;
  }
  return null;
}

function fitsExtraction(video: FoundVideo): boolean {
  const { durationSeconds } = video;
  return durationSeconds !== null && durationSeconds >= MIN_DURATION_SECONDS && durationSeconds <= MAX_DURATION_SECONDS;
}

/** Videos worth extracting for a creator or a typed query; null when there is nothing to search. */
export async function findVideos(
  search: VideoSearchPort,
  lang: string,
  request: VideoSearchRequest,
): Promise<FoundVideo[] | null> {
  if (!CREATORS[lang]) return null;
  const creator = "creator" in request ? findCreator(lang, request.creator) : null;
  const query = "creator" in request ? creator?.name : request.query.trim();
  if (!query) return null;

  const seen = new Set<string>();
  const found: FoundVideo[] = [];
  for (const video of await search.search(query, lang)) {
    if (!fitsExtraction(video) || seen.has(video.videoId)) continue;
    seen.add(video.videoId);
    found.push(video);
  }
  if (creator) {
    // A name search also returns reactions and reuploads by others; the creator's own videos lead.
    const own = (video: FoundVideo) => video.channel.toLowerCase().includes(creator.name.toLowerCase());
    found.sort((a, b) => Number(own(b)) - Number(own(a)));
  }
  return found.slice(0, MAX_FOUND_VIDEOS);
}

/** Case and punctuation aside: a channel "А поговорить?" is the "А поговорить" of our list. */
function plainName(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * The creator's picture, read off their own videos among the found ones; null when none is surely theirs. A name
 * search also returns namesakes and reuploads, so a channel called otherwise needs two videos and a shared name.
 */
export function creatorAvatar(lang: string, creatorId: string, videos: readonly FoundVideo[]): string | null {
  const name = findCreator(lang, creatorId)?.name;
  if (!name) return null;
  const wanted = plainName(name);
  const exact = videos.find((video) => video.channelAvatarUrl && plainName(video.channel) === wanted);
  if (exact) return exact.channelAvatarUrl;
  const byChannel = new Map<string, FoundVideo[]>();
  for (const video of videos) {
    const channel = plainName(video.channel);
    if (!channel || !(channel.includes(wanted) || wanted.includes(channel))) continue;
    byChannel.set(channel, [...(byChannel.get(channel) ?? []), video]);
  }
  const [most] = [...byChannel.values()].sort((a, b) => b.length - a.length);
  return most && most.length > 1 ? (most[0]?.channelAvatarUrl ?? null) : null;
}

const AVATAR_SEARCH_GAP_MS = 2_000;
const MAX_FAILURES_IN_A_ROW = 3;

/**
 * Finds the pictures still missing for the creators on offer, so a learner sees them without opening anyone.
 * One search at a time with a pause, and none after several failures in a row: YouTube blocks an address that
 * asks too fast, and the same address serves the learners' own searches.
 */
export async function fillCreatorAvatars(deps: {
  search: VideoSearchPort;
  repository: Pick<VideoVocabularyRepository, "findCreatorAvatars" | "saveCreatorAvatar">;
  pause?: (ms: number) => Promise<void>;
}): Promise<{ saved: number; notFound: string[]; failed: number }> {
  const pause = deps.pause ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const languages = [...getVideoCreatorLanguages()];
  const known = new Set(
    (await deps.repository.findCreatorAvatars(languages)).map((avatar) => `${avatar.language}:${avatar.creatorId}`),
  );
  const missing = languages.flatMap((language) =>
    getVideoCreatorGroups(language)
      .flatMap((group) => group.creators)
      .filter((creator) => !known.has(`${language}:${creator.id}`))
      .map((creator) => ({ language, creator })),
  );

  const result = { saved: 0, notFound: [] as string[], failed: 0 };
  let failuresInARow = 0;
  for (const { language, creator } of missing) {
    try {
      const avatarUrl = creatorAvatar(language, creator.id, await deps.search.search(creator.name, language));
      if (avatarUrl) {
        await deps.repository.saveCreatorAvatar({ language, creatorId: creator.id, avatarUrl });
        result.saved++;
      } else result.notFound.push(`${language}:${creator.id}`);
      failuresInARow = 0;
    } catch {
      result.failed++;
      failuresInARow++;
      if (failuresInARow === MAX_FAILURES_IN_A_ROW) break;
    }
    await pause(AVATAR_SEARCH_GAP_MS);
  }
  return result;
}
