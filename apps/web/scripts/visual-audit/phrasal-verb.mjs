/**
 * The fullest realistic word card: a phrasal verb with every part a card can show filled in, at the length the model
 * writes them. `short` leaves most parts out and `long` is only extreme strings, so neither shows how a full card reads.
 */
const translations = [
  {
    lang: "ru",
    text: "мириться с",
    expressionType: "literal",
    equivalentNote: null,
    usageNote: "Говорят о неприятном человеке, шуме, поведении или условиях, которые приходится терпеть долго.",
    connotationWarning: null,
    alternatives: ["смириться с", "сносить"],
    synonyms: ["терпеть", "выносить", "переносить"],
    examples: [
      { context: "home", target: "Я больше не могу мириться с этим шумом.", native: null },
      { context: "work", target: "Почему ты терпишь такое отношение?", native: null },
    ],
  },
  {
    lang: "de",
    text: "sich etwas gefallen lassen",
    expressionType: "idiomatic_equivalent",
    equivalentNote: "Немецкое выражение подчёркивает, что человек позволяет так с собой обращаться.",
    usageNote: "Чаще всего встречается с отрицанием: «das lasse ich mir nicht gefallen».",
    connotationWarning: "С отрицанием звучит резко, почти как угроза: в разговоре с начальником лучше выбрать «hinnehmen».",
    alternatives: ["mit etwas leben", "sich mit etwas abfinden"],
    synonyms: ["ertragen", "hinnehmen", "dulden", "aushalten"],
    examples: [
      { context: "work", target: "Das lasse ich mir nicht länger gefallen!", native: "Я не собираюсь больше это терпеть!" },
      { context: "home", target: "Warum lässt du dir das von ihm gefallen?", native: "Почему ты позволяешь ему так с собой обращаться?" },
      { context: "city", target: "Wir müssen den Lärm der Baustelle wohl hinnehmen.", native: "Похоже, нам придётся мириться с шумом стройки." },
    ],
  },
  {
    lang: "cs",
    text: "snášet",
    expressionType: "literal",
    equivalentNote: null,
    usageNote: "Глагол несовершенного вида; о разовой ситуации говорят «snést».",
    connotationWarning: "Нейтральное слово, но «nesnáším» означает уже «ненавижу».",
    alternatives: ["smířit se s něčím"],
    synonyms: ["trpět", "tolerovat", "vydržet"],
    examples: [
      { context: "home", target: "Nevím, jak to s ním můžeš snášet.", native: "Не понимаю, как ты его терпишь." },
      { context: "work", target: "Takové chování nebudu tolerovat.", native: "Такое поведение я терпеть не буду." },
    ],
  },
];

const sourceUsage = {
  headword: "put up with",
  explanation:
    "Неразделяемый фразовый глагол: между его частями ничего не вставляют, а дополнение идёт после with — put up with somebody / something. Разговорный, но уместен и на работе; в официальном тексте вместо него пишут tolerate.",
  synonyms: ["tolerate", "endure", "bear", "stand for"],
  examples: [
    { context: "home", target: "I can't put up with this noise any longer.", native: "Я больше не могу терпеть этот шум." },
    { context: "work", target: "She has put up with his moods for years.", native: "Она годами мирится с его перепадами настроения." },
  ],
};

const word = { original: "put up with", sourceLang: "en", emoji: "😤", nativeMeaning: "терпеть что-то неприятное, не пытаясь это изменить", inputType: "phrase", etymologyEligible: true };
const etymology =
  "Put восходит к древнеанглийскому putian — «толкать, класть». Сочетание put up в XVI веке значило «убрать, спрятать»: обиду «убирали в карман», то есть не отвечали на неё. Отсюда к XVIII веку put up with и стало значить «терпеть».";

/** The same answers with this word on every card: translating, reviewing and opening it from the dictionary. */
export function withPhrasalVerb(answers) {
  const entry = answers["GET /dictionary/1"];
  const review = entry.details[0].review;
  const detail = {
    ...entry,
    ...word,
    etymology,
    sourceUsage,
    translations: translations.map(({ lang, text }) => ({ lang, text })),
    details: translations.map((translation) => ({ ...translation, review })),
  };
  const next = answers["GET /review/next"];
  const front = { ...next.card.front, headword: word.original, synonyms: sourceUsage.synonyms, example: sourceUsage.examples[0].target, hint: "Когда нет сил, но приходится" };
  const settings = { ...answers["GET /settings"], learningLangs: ["en", "de", "cs"] };
  return {
    ...answers,
    "GET /settings": settings,
    "GET /dictionary/1": detail,
    "POST /translate": { ...answers["POST /translate"], ...word, targetLangs: ["ru", "de", "cs"], translations, sourceUsage },
    "POST /translate/etymology": { etymology },
    "GET /review/next": { ...next, card: { ...next.card, front, detail, audio: { langs: ["en", "de", "cs"], access: "ok" } } },
  };
}
