import type { SceneGame } from "./game.js";

/** Two places in every room, so that asking about the room first pays. */
const ROOMS = [
  {
    en: "Kitchen",
    ru: "Кухня",
    spots: [
      { en: "on the table", ru: "на столе" },
      { en: "in the cupboard", ru: "в шкафу" },
    ],
  },
  {
    en: "Bedroom",
    ru: "Спальня",
    spots: [
      { en: "under the bed", ru: "под кроватью" },
      { en: "on the chair", ru: "на стуле" },
    ],
  },
  {
    en: "Bathroom",
    ru: "Ванная",
    spots: [
      { en: "behind the door", ru: "за дверью" },
      { en: "on the shelf", ru: "на полке" },
    ],
  },
  {
    en: "Living room",
    ru: "Гостиная",
    spots: [
      { en: "behind the sofa", ru: "за диваном" },
      { en: "next to the lamp", ru: "рядом с лампой" },
    ],
  },
] as const;

const PLACES = ROOMS.flatMap((room) => room.spots.map((spot) => ({ room, spot })));
const inWords = (place: number, lang: "en" | "ru") => {
  const { room, spot } = PLACES[place] ?? PLACES[0];
  return `${room[lang]}, ${spot[lang]}`;
};

export const KEYS_IN_FLAT: SceneGame = {
  secrets: PLACES.length,
  answers: PLACES.length,
  isRight: (secret, answer) => secret === answer,
  brief: (secret) =>
    `Where the spare keys are: ${inWords(secret, "en")}. You are in a meeting and answer only yes or no, with three or four words more at most, in every line but the first. Never name the room or the place yourself: asked where they are, say that you can only answer yes or no. Answer truly to each guess; "in the kitchen?" is a guess too.`,
  outcome: (secret, answer) =>
    secret === answer
      ? `The learner has just looked here: ${inWords(answer, "en")}, and found the keys. Be glad and say goodbye.`
      : `The learner has just looked here: ${inWords(answer, "en")}. The keys are not there: say so, and whether at least the room is right.`,
  view: (lang) => ({
    kind: "flat",
    how: { en: "Guess aloud: which room, where in it.", ru: "Угадывайте вслух: в какой комнате, где именно." }[lang],
    give: { en: "Look here", ru: "Посмотреть здесь" }[lang],
    secrets: PLACES.length,
    answers: PLACES.map((_, place) => inWords(place, lang)),
    rooms: ROOMS.map((room) => ({ name: room[lang], spots: room.spots.map((spot) => spot[lang]) })),
  }),
};
