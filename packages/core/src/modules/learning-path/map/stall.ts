import type { SceneGame } from "./game.js";

/** Of each of the three the stall has two kinds, and only the learner's purse decides between them. */
const GOODS = [
  { en: ["red apples", "green apples"], ru: ["красные яблоки", "зелёные яблоки"] },
  { en: ["white bread", "dark bread"], ru: ["белый хлеб", "чёрный хлеб"] },
  { en: ["soft cheese", "hard cheese"], ru: ["мягкий сыр", "твёрдый сыр"] },
] as const;
const PURSE = 10;
/** Today's prices, in the order of `GOODS`. */
const PRICES = [
  [2, 4, 3, 2, 5, 7],
  [5, 3, 1, 4, 6, 5],
  [4, 2, 4, 3, 4, 6],
  [1, 3, 5, 3, 8, 6],
] as const;

const BASKETS = 2 ** GOODS.length;
/** Basket n: its bit for each of the goods says which kind is taken. */
const inBasket = (basket: number) => GOODS.map((_, good) => good * 2 + ((basket >> good) & 1));
const total = (secret: number, basket: number) =>
  inBasket(basket).reduce((sum, item) => sum + (PRICES[secret]?.[item] ?? 0), 0);
const items = (lang: "en" | "ru") => GOODS.flatMap((good) => [...good[lang]]);
const inWords = (basket: number, lang: "en" | "ru") =>
  inBasket(basket)
    .map((item) => items(lang)[item])
    .join(", ");

export const MARKET_STALL: SceneGame = {
  secrets: PRICES.length,
  answers: BASKETS,
  isRight: (secret, answer) => total(secret, answer) <= PURSE,
  brief: (secret) =>
    `Today's prices in euros: ${items("en")
      .map((item, index) => `${item} ${PRICES[secret]?.[index]}`)
      .join(
        "; ",
      )}. The learner has to take one kind of apples, of bread and of cheese, and has ${PURSE} euros: you do not know how much they have. Tell a price only when it is asked, one or two at a time, the number in words. Asked which is cheaper, answer truly. The prices do not move.`,
  outcome: (secret, answer) => {
    const sum = total(secret, answer);
    const now = `The learner has just put into the basket: ${inWords(answer, "en")}. It comes to ${sum} euros.`;
    return sum <= PURSE
      ? `${now} They pay: name the sum, thank them and say goodbye.`
      : `${now} They have only ${PURSE}: name the sum, say that it is not enough and that something else is cheaper.`;
  },
  view: (lang) => ({
    kind: "stall",
    how: {
      en: `You have €${PURSE}. Ask the prices and take one of each.`,
      ru: `У вас ${PURSE} €. Узнайте цены и возьмите по одному из каждой пары.`,
    }[lang],
    give: { en: "Pay", ru: "Заплатить" }[lang],
    secrets: PRICES.length,
    answers: Array.from({ length: BASKETS }, (_, basket) => inWords(basket, lang)),
    goods: GOODS.map((good) => [...good[lang]]),
  }),
};
