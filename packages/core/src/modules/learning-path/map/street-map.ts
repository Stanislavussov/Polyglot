import type { GameView, SceneGame } from "./game.js";
import type { SkillTextLang } from "./types.js";

/** House n: which street off the main one (4), which way to turn (2), which side the house is on (1). */
const HOUSES = 8;
const SECOND = 4;
const RIGHT = 2;
const ON_THE_RIGHT = 1;

const way = (house: number) => ({
  street: house & SECOND ? "second" : "first",
  turn: house & RIGHT ? "right" : "left",
  side: house & ON_THE_RIGHT ? "right" : "left",
});

const TEXT: Record<
  SkillTextLang,
  Pick<GameView, "how" | "give"> & { start: string; label: (house: number) => string }
> = {
  en: {
    how: "Ask the way and tap the house you are led to.",
    give: "Go there",
    start: "You are here",
    label: (house) => {
      const { street, turn, side } = way(house);
      return `The ${street} street on the ${turn}, the house on the ${side}`;
    },
  },
  ru: {
    how: "Спросите дорогу и нажмите на дом, к которому вас ведут.",
    give: "Идти сюда",
    start: "Вы здесь",
    label: (house) => {
      const { street, turn, side } = way(house);
      return `${street === "first" ? "Первая" : "Вторая"} улица ${turn === "left" ? "налево" : "направо"}, дом ${side === "left" ? "слева" : "справа"}`;
    },
  },
};

export const MUSEUM_MAP: SceneGame = {
  secrets: HOUSES,
  answers: HOUSES,
  isRight: (secret, answer) => secret === answer,
  brief: (secret) => {
    const { street, turn, side } = way(secret);
    return `The way to the museum from where you both stand: 1) go straight on; 2) take the ${street} street on the ${turn}; 3) the museum is on the ${side}-hand side of it. The learner has a plan of the streets with eight houses and no names on it. Give one step at a time, and the next one when they ask on or show that they have understood. Say a step again in other words when asked. Never name any other street or building.`;
  },
  outcome: (secret, answer) => {
    const { street, turn, side } = way(answer);
    const now = `The learner has just walked to the ${street} street on the ${turn}, the house on the ${side}.`;
    return secret === answer
      ? `${now} It is the museum: say so and wish them a good visit.`
      : `${now} It is not the museum: say so, and say again the one step where they went wrong.`;
  },
  view: (lang) => {
    const { how, give, start, label } = TEXT[lang];
    return {
      kind: "map",
      how,
      give,
      start,
      secrets: HOUSES,
      answers: Array.from({ length: HOUSES }, (_, house) => label(house)),
    };
  },
};
