/** Every interface language the product ships; the voice has to sound right in all of them. */
export const BENCHMARK_LANGS = ["en", "ru", "uk", "de", "fr", "es", "it", "pt", "pl", "cs", "kk"] as const;

export interface TtsCase {
  id: string;
  lang: string;
  /** What the tutor says. Punctuation is deliberate: it is what drives intonation. */
  text: string;
  /**
   * Homograph lines come twice: `plain` checks whether the voice picks the stress from context,
   * `stressed` carries U+0301 marks and checks whether the voice obeys them.
   */
  stress?: "plain" | "stressed";
}

const ACUTE = "\u0301";

/** Writes "за+мок" as "за" + U+0301 + "мок": the combining mark is invisible in an editor, so fixtures spell it with "+". */
function stressed(text: string): string {
  return text.replaceAll("+", ACUTE);
}

function homograph(id: string, lang: string, marked: string): TtsCase[] {
  return [
    { id: `${id}-plain`, lang, text: marked.replaceAll("+", ""), stress: "plain" },
    { id: `${id}-stressed`, lang, text: stressed(marked), stress: "stressed" },
  ];
}

const TUTOR_LINES: Readonly<Record<string, readonly string[]>> = {
  en: [
    "Oh, that sounds great! What did you do after the movie?",
    "Hmm, I'm not sure I understood. Could you say that again, a bit slower?",
    "You went to the cinema yesterday? Nice. Who did you go with?",
  ],
  ru: [
    "О, звучит здорово! А что ты делал после фильма?",
    "Хм, я не совсем понял. Можешь повторить чуть медленнее?",
    "Ты вчера ходил в кино? Здорово. А с кем ты ходил?",
  ],
  uk: [
    "О, звучить чудово! А що ти робив після фільму?",
    "Хм, я не зовсім зрозумів. Можеш повторити трохи повільніше?",
    "Ти вчора ходив у кіно? Класно. А з ким ти ходив?",
  ],
  de: [
    "Oh, das klingt toll! Was hast du nach dem Film gemacht?",
    "Hm, das habe ich nicht ganz verstanden. Kannst du es bitte etwas langsamer wiederholen?",
    "Du warst gestern im Kino? Schön. Mit wem warst du dort?",
  ],
  fr: [
    "Oh, ça a l'air génial ! Qu'est-ce que tu as fait après le film ?",
    "Hmm, je n'ai pas bien compris. Tu peux répéter un peu plus lentement ?",
    "Tu es allé au cinéma hier ? Super. Avec qui ?",
  ],
  es: [
    "¡Oh, suena genial! ¿Qué hiciste después de la película?",
    "Mmm, no lo he entendido del todo. ¿Puedes repetirlo un poco más despacio?",
    "¿Fuiste al cine ayer? Qué bien. ¿Con quién fuiste?",
  ],
  it: [
    "Oh, sembra fantastico! Che cosa hai fatto dopo il film?",
    "Mmm, non ho capito bene. Puoi ripetere un po' più lentamente?",
    "Sei andato al cinema ieri? Bello. Con chi sei andato?",
  ],
  pt: [
    "Ah, que legal! O que você fez depois do filme?",
    "Hum, não entendi muito bem. Pode repetir um pouco mais devagar?",
    "Você foi ao cinema ontem? Que bom. Com quem você foi?",
  ],
  pl: [
    "O, brzmi świetnie! Co robiłeś po filmie?",
    "Hmm, nie do końca zrozumiałem. Możesz powtórzyć trochę wolniej?",
    "Byłeś wczoraj w kinie? Fajnie. Z kim poszedłeś?",
  ],
  cs: [
    "Ó, to zní skvěle! Co jsi dělal po filmu?",
    "Hm, úplně jsem tomu nerozuměl. Můžeš to zopakovat trochu pomaleji?",
    "Byl jsi včera v kině? Super. S kým jsi tam byl?",
  ],
  kk: [
    "О, керемет екен! Фильмнен кейін не істедің?",
    "Хм, мен толық түсінбедім. Сәл баяуырақ қайталай аласың ба?",
    "Кеше кинотеатрға бардың ба? Тамаша. Кіммен бардың?",
  ],
};

export const TTS_CASES: readonly TtsCase[] = [
  ...Object.entries(TUTOR_LINES).flatMap(([lang, lines]) =>
    lines.map((text, index) => ({ id: `${lang}-line-${index + 1}`, lang, text })),
  ),
  ...homograph("ru-zamok-castle", "ru", "Это очень старый за+мок."),
  ...homograph("ru-zamok-lock", "ru", "На двери висит замо+к."),
  ...homograph("ru-muka-torment", "ru", "Учить эти правила — настоящая му+ка."),
  ...homograph("ru-muka-flour", "ru", "Для блинов нужна мука+ и молоко."),
  ...homograph("ru-plachu-cry", "ru", "Я пла+чу, когда смотрю этот фильм."),
  ...homograph("ru-plachu-pay", "ru", "Сегодня я плачу+ за ужин."),
  ...homograph("uk-zamok-castle", "uk", "Це дуже старий за+мок."),
  ...homograph("uk-zamok-lock", "uk", "На дверях висить замо+к."),
  ...homograph("uk-atlas-book", "uk", "Відкрий а+тлас на сторінці десять."),
  ...homograph("uk-atlas-fabric", "uk", "Ця сукня пошита з атла+су."),
];

export interface SttCase {
  id: string;
  lang: string;
  /** A learner's sentence with a real mistake, read aloud by the speaker voice. */
  spoken: string;
  /** The wrong fragments: all must survive transcription for the mistake to be visible. */
  keep: readonly string[];
  /** The corrected forms: finding one means the transcriber tidied the mistake away. */
  tidy: readonly string[];
}

export const STT_CASES: readonly SttCase[] = [
  {
    id: "en-tense",
    lang: "en",
    spoken: "Yesterday I go to the cinema with my friend.",
    keep: ["i go"],
    tidy: ["i went"],
  },
  {
    id: "en-agreement",
    lang: "en",
    spoken: "She don't like coffee very much.",
    keep: ["she don't"],
    tidy: ["she doesn't"],
  },
  {
    id: "en-preposition",
    lang: "en",
    spoken: "I am living here since three years.",
    keep: ["since three years"],
    tidy: ["for three years"],
  },
  {
    id: "de-word-order",
    lang: "de",
    spoken: "Gestern ich habe einen Film gesehen.",
    keep: ["gestern ich habe"],
    tidy: ["gestern habe ich"],
  },
  {
    id: "de-case",
    lang: "de",
    spoken: "Ich bin mit meine Freundin nach Hause gegangen.",
    keep: ["mit meine freundin"],
    tidy: ["mit meiner freundin"],
  },
  { id: "es-conjugation", lang: "es", spoken: "Ayer yo va al cine con mi amiga.", keep: ["yo va"], tidy: ["yo fui"] },
  { id: "es-gender", lang: "es", spoken: "La problema es muy difícil.", keep: ["la problema"], tidy: ["el problema"] },
  {
    id: "fr-contraction",
    lang: "fr",
    spoken: "Je suis allé à le cinéma hier.",
    keep: ["à le cinéma"],
    tidy: ["au cinéma"],
  },
  {
    id: "fr-auxiliary",
    lang: "fr",
    spoken: "Elle a venu chez moi hier.",
    keep: ["elle a venu"],
    tidy: ["elle est venue"],
  },
  { id: "it-auxiliary", lang: "it", spoken: "Ieri ho andato al cinema.", keep: ["ho andato"], tidy: ["sono andato"] },
  { id: "pt-conjugation", lang: "pt", spoken: "Ontem eu vai ao cinema.", keep: ["eu vai"], tidy: ["eu fui"] },
  {
    id: "ru-case",
    lang: "ru",
    spoken: "Вчера я ходил в кино с моя подруга.",
    keep: ["с моя подруга"],
    tidy: ["с моей подругой"],
  },
  {
    id: "ru-gender",
    lang: "ru",
    spoken: "Я живу в этой городе три года.",
    keep: ["в этой городе"],
    tidy: ["в этом городе"],
  },
  { id: "uk-case", lang: "uk", spoken: "Я живу в цей місто три роки.", keep: ["в цей місто"], tidy: ["в цьому місті"] },
  { id: "pl-person", lang: "pl", spoken: "Wczoraj ja poszedł do kina.", keep: ["ja poszedł"], tidy: ["poszedłem"] },
  { id: "cs-case", lang: "cs", spoken: "Včera já šel do kino.", keep: ["do kino"], tidy: ["do kina"] },
  { id: "kk-tense", lang: "kk", spoken: "Мен кеше кинотеатрға барамын.", keep: ["барамын"], tidy: ["бардым"] },
];

/** The hint the benchmark tries on each transcriber, in English because every model reads English. */
export const VERBATIM_PROMPT =
  "Transcribe exactly what the speaker says, word for word. The speaker is a language learner: keep every grammar mistake, wrong ending and wrong word order as spoken. Never correct the speaker.";

export interface TurnEndCase {
  id: string;
  lang: string;
  utterance: string;
  tutorLine?: string;
  /** Has the learner finished their turn? */
  complete: boolean;
}

export const TURN_END_CASES: readonly TurnEndCase[] = [
  { id: "en-sentence", lang: "en", utterance: "Yesterday I went to the cinema.", complete: true },
  { id: "en-short-answer", lang: "en", utterance: "Pizza.", tutorLine: "What did you eat?", complete: true },
  { id: "en-wrong-but-done", lang: "en", utterance: "I go to cinema yesterday.", complete: true },
  { id: "en-think-so", lang: "en", utterance: "I think so.", complete: true },
  { id: "en-question", lang: "en", utterance: "Could you repeat that, please?", complete: true },
  { id: "en-article", lang: "en", utterance: "Yesterday I went to the", complete: false },
  { id: "en-possessive", lang: "en", utterance: "I wanted to tell you about my", complete: false },
  { id: "en-subordinate", lang: "en", utterance: "When I was a child", complete: false },
  { id: "en-ask-word", lang: "en", utterance: "How do you say", complete: false },
  { id: "en-would-like", lang: "en", utterance: "I would like to", complete: false },
  { id: "ru-sentence", lang: "ru", utterance: "Вчера я ходил в кино.", complete: true },
  { id: "ru-short-answer", lang: "ru", utterance: "Да, конечно.", tutorLine: "Тебе понравился фильм?", complete: true },
  { id: "ru-dont-know", lang: "ru", utterance: "Я не знаю.", complete: true },
  { id: "ru-because", lang: "ru", utterance: "Вчера я ходил в кино, потому что", complete: false },
  { id: "ru-subordinate", lang: "ru", utterance: "Когда я был маленьким", complete: false },
  { id: "ru-no-object", lang: "ru", utterance: "Я хочу купить", complete: false },
  { id: "ru-ask-word", lang: "ru", utterance: "Как это сказать", complete: false },
  { id: "de-sentence", lang: "de", utterance: "Ich habe gestern einen Film gesehen.", complete: true },
  {
    id: "de-short-answer",
    lang: "de",
    utterance: "Ja, sehr gern.",
    tutorLine: "Möchtest du einen Kaffee?",
    complete: true,
  },
  { id: "de-open-perfekt", lang: "de", utterance: "Ich habe gestern", complete: false },
  { id: "de-subordinate", lang: "de", utterance: "Wenn ich Zeit habe", complete: false },
  { id: "de-weil", lang: "de", utterance: "Ich bin müde, weil", complete: false },
  { id: "es-sentence", lang: "es", utterance: "Fui al cine con mi hermana.", complete: true },
  { id: "es-subordinate", lang: "es", utterance: "Cuando era pequeño", complete: false },
  { id: "es-article", lang: "es", utterance: "Quiero comprar un", complete: false },
  { id: "fr-sentence", lang: "fr", utterance: "J'ai vu un film hier soir.", complete: true },
  { id: "fr-contraction", lang: "fr", utterance: "Je voudrais aller au", complete: false },
  { id: "fr-parce-que", lang: "fr", utterance: "Parce que je", complete: false },
  { id: "it-sentence", lang: "it", utterance: "Sono andato al mare.", complete: true },
  { id: "it-contraction", lang: "it", utterance: "Ieri sono andato al", complete: false },
  { id: "pt-sentence", lang: "pt", utterance: "Eu gosto de café.", complete: true },
  { id: "pt-article", lang: "pt", utterance: "Eu queria comprar um", complete: false },
  { id: "pl-sentence", lang: "pl", utterance: "Wczoraj byłem w kinie.", complete: true },
  { id: "pl-preposition", lang: "pl", utterance: "Wczoraj poszedłem do", complete: false },
  { id: "uk-sentence", lang: "uk", utterance: "Я люблю каву.", complete: true },
  { id: "uk-preposition", lang: "uk", utterance: "Я хочу поїхати до", complete: false },
  { id: "cs-sentence", lang: "cs", utterance: "Včera jsem byl v kině.", complete: true },
  { id: "cs-subordinate", lang: "cs", utterance: "Když jsem byl malý", complete: false },
  { id: "kk-sentence", lang: "kk", utterance: "Мен кітап оқыдым.", complete: true },
  { id: "kk-and", lang: "kk", utterance: "Мен кеше дүкенге бардым және", complete: false },
];
