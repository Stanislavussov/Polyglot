import type { SceneGame } from "./game.js";

const DAYS = [
  { en: ["Monday", "Mon"], ru: ["Понедельник", "Пн"], plan: { en: "work", ru: "работа" } },
  { en: ["Tuesday", "Tue"], ru: ["Вторник", "Вт"], plan: null },
  { en: ["Wednesday", "Wed"], ru: ["Среда", "Ср"], plan: { en: "sport", ru: "спорт" } },
  { en: ["Thursday", "Thu"], ru: ["Четверг", "Чт"], plan: null },
  { en: ["Friday", "Fri"], ru: ["Пятница", "Пт"], plan: { en: "family", ru: "семья" } },
  { en: ["Saturday", "Sat"], ru: ["Суббота", "Сб"], plan: null },
  { en: ["Sunday", "Sun"], ru: ["Воскресенье", "Вс"], plan: null },
] as const;

/** The learner's own free evenings: the friend is free on just one of them. */
const FREE = DAYS.flatMap(({ plan }, day) => (plan ? [] : [day]));
const nameOf = (day: number) => DAYS[day]?.en[0] ?? "";
const busyWith = FREE.map((day) => nameOf(day));

export const CINEMA_WEEK: SceneGame = {
  secrets: FREE.length,
  answers: DAYS.length,
  isRight: (secret, answer) => FREE[secret] === answer,
  brief: (secret) => {
    const free = nameOf(FREE[secret] ?? 0);
    const busy = busyWith.filter((day) => day !== free).join(", ");
    return `Your evenings this week: free on Wednesday, Friday and ${free}; busy on Monday, ${busy}, each with something ordinary you can name when asked. The learner has plans of their own that you do not know. Asked when you are free, name Wednesday or Friday, one of them at a time. Say that you are free on ${free} only when the learner asks about that very day, or has turned down both of the others.`;
  },
  outcome: (secret, answer) =>
    FREE[secret] === answer
      ? `The learner has just written ${nameOf(answer)} into the calendar. You are free then: say you are glad, name a time and say goodbye.`
      : `The learner has just written ${nameOf(answer)} into the calendar. You cannot then: say so and why.`,
  view: (lang) => ({
    kind: "week",
    how: {
      en: "Your evenings are here, hers you find out. Tap the one that suits you both.",
      ru: "Здесь ваши вечера, её узнайте сами. Нажмите на тот, что подходит обоим.",
    }[lang],
    give: { en: "Agree on this day", ru: "Договориться на этот день" }[lang],
    secrets: FREE.length,
    answers: DAYS.map((day) => day[lang][0]),
    days: DAYS.map((day) => ({ short: day[lang][1], plan: day.plan?.[lang] ?? null })),
  }),
};
