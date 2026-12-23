import type { SupportedLang } from "../modules/i18n/types.js";
import type { LanguageTranslation, TranslateOutput } from "../modules/translation/types.js";
import type { TemplateFields } from "./translation-template.types.js";

interface PreviewNotes {
  original: string;
  equivalentNote: string;
  connotationWarning: string;
  /** The learner's-language side of each example, in the order of the shared sentences. */
  examples: readonly [string, string, string];
}

const EXAMPLE_CONTEXTS = ["neutral", "colloquial", "home"] as const;

const ENGLISH_NOTES: Record<Exclude<SupportedLang, "en">, PreviewNotes> = {
  cs: {
    original: "brnkačka",
    equivalentNote: "Doslova „kus dortu“. Anglicky se tak říká o něčem velmi snadném.",
    connotationWarning: "Hovorový výraz. Do pracovního e-mailu se hodí spíš very easy.",
    examples: ["Ta zkouška byla brnkačka.", "Neboj, bude to snadné.", "S tímhle receptem je pečení hračka."],
  },
  de: {
    original: "ein Kinderspiel",
    equivalentNote: "Wörtlich „ein Stück Kuchen“. So nennt man auf Englisch etwas sehr Leichtes.",
    connotationWarning: "Umgangssprachlich. In einer geschäftlichen E-Mail passt very easy besser.",
    examples: [
      "Die Prüfung war ein Kinderspiel.",
      "Keine Sorge, das wird ganz leicht.",
      "Mit diesem Rezept ist Backen kinderleicht.",
    ],
  },
  es: {
    original: "pan comido",
    equivalentNote: "Literalmente, «un trozo de pastel». En inglés se dice de algo muy fácil.",
    connotationWarning: "Expresión coloquial. En un correo de trabajo es mejor very easy.",
    examples: [
      "El examen fue pan comido.",
      "No te preocupes, será muy fácil.",
      "Con esta receta, hornear es un juego de niños.",
    ],
  },
  fr: {
    original: "un jeu d'enfant",
    equivalentNote: "Littéralement « une part de gâteau ». En anglais, cela se dit de quelque chose de très facile.",
    connotationWarning: "Expression familière. Dans un e-mail professionnel, préférez very easy.",
    examples: [
      "L'examen était un jeu d'enfant.",
      "Ne t'inquiète pas, ce sera facile.",
      "Avec cette recette, la pâtisserie devient un jeu d'enfant.",
    ],
  },
  it: {
    original: "un gioco da ragazzi",
    equivalentNote: "Letteralmente «una fetta di torta». In inglese si dice di una cosa molto facile.",
    connotationWarning: "Espressione colloquiale. In un'e-mail di lavoro è meglio very easy.",
    examples: [
      "L'esame è stato un gioco da ragazzi.",
      "Non preoccuparti, sarà facile.",
      "Con questa ricetta, fare dolci è un gioco da ragazzi.",
    ],
  },
  kk: {
    original: "оп-оңай",
    equivalentNote: "Сөзбе-сөз — «бір тілім торт». Ағылшынша өте оңай іс туралы осылай айтады.",
    connotationWarning: "Ауызекі тіркес. Іскери хатта very easy деп жазған дұрыс.",
    examples: ["Емтихан оп-оңай болды.", "Уайымдама, оңай болады.", "Бұл рецептпен тоқаш пісіру — баланың ойыны."],
  },
  pl: {
    original: "bułka z masłem",
    equivalentNote: "Dosłownie „kawałek ciasta”. Tak po angielsku mówi się o czymś bardzo łatwym.",
    connotationWarning: "Wyrażenie potoczne. W służbowym mailu lepiej napisać very easy.",
    examples: [
      "Egzamin to była bułka z masłem.",
      "Nie martw się, to będzie łatwe.",
      "Z tym przepisem pieczenie to dziecinna zabawa.",
    ],
  },
  pt: {
    original: "brincadeira de criança",
    equivalentNote: "Literalmente, «um pedaço de bolo». Em inglês, diz-se de algo muito fácil.",
    connotationWarning: "Expressão coloquial. Num e-mail de trabalho, é melhor very easy.",
    examples: [
      "O exame foi brincadeira de criança.",
      "Não se preocupe, vai ser fácil.",
      "Com esta receita, fazer bolos é brincadeira de criança.",
    ],
  },
  ru: {
    original: "проще простого",
    equivalentNote: "Дословно — «кусок торта». Так по-английски говорят об очень лёгком деле.",
    connotationWarning: "Разговорное выражение. В деловом письме лучше написать very easy.",
    examples: [
      "Экзамен был проще простого.",
      "Не волнуйся, это будет легко.",
      "С этим рецептом печь — детская забава.",
    ],
  },
  uk: {
    original: "простіше простого",
    equivalentNote: "Дослівно — «шматок торта». Так англійською кажуть про дуже легку справу.",
    connotationWarning: "Розмовний вислів. У діловому листі краще написати very easy.",
    examples: [
      "Іспит був простіший простого.",
      "Не хвилюйся, це буде легко.",
      "З цим рецептом пекти — дитяча забавка.",
    ],
  },
};

const SPANISH_NOTES: PreviewNotes = {
  original: "a piece of cake",
  equivalentNote: "Literally “eaten bread”. Spanish speakers say it about something very easy.",
  connotationWarning: "Informal. In a work email, “muy fácil” is safer.",
  examples: [
    "The exam was a piece of cake.",
    "Don't worry, it'll be a breeze.",
    "With this recipe, baking is child's play.",
  ],
};

function sampleBlock(
  words: { text: string; synonyms: string[]; alternatives: string[]; examples: readonly [string, string, string] },
  notes: PreviewNotes,
): LanguageTranslation {
  return {
    text: words.text,
    expressionType: "idiomatic_equivalent",
    equivalentNote: notes.equivalentNote,
    connotationWarning: notes.connotationWarning,
    synonyms: words.synonyms.map((text) => ({ text })),
    alternatives: words.alternatives.map((text) => ({ text, synonyms: [] })),
    examples: words.examples.map((target, i) => ({
      context: EXAMPLE_CONTEXTS[i] ?? "neutral",
      target,
      native: notes.examples[i],
    })),
  };
}

/**
 * The template editor's sample card, readable in the interface language. An idiom,
 * because only an idiom has something to show for every toggle: a plain noun left
 * "idiom notes" switching nothing.
 */
export function templatePreviewOutput(lang: SupportedLang): TranslateOutput {
  const base = { emoji: "🍰", nativeSynonyms: [], sourceLang: lang };
  if (lang === "en") {
    const es = sampleBlock(
      {
        text: "pan comido",
        synonyms: ["coser y cantar", "facilísimo"],
        alternatives: ["un juego de niños", "muy fácil"],
        examples: [
          "El examen fue pan comido.",
          "Tranquilo, será coser y cantar.",
          "Con esta receta, hornear es un juego de niños.",
        ],
      },
      SPANISH_NOTES,
    );
    return { ...base, original: SPANISH_NOTES.original, translations: { es } };
  }
  const notes = ENGLISH_NOTES[lang];
  const en = sampleBlock(
    {
      text: "a piece of cake",
      synonyms: ["a breeze", "a cinch"],
      alternatives: ["child's play", "as easy as pie"],
      examples: [
        "The exam was a piece of cake.",
        "Don't worry, it'll be a breeze.",
        "With this recipe, baking is child's play.",
      ],
    },
    notes,
  );
  return { ...base, original: notes.original, translations: { en } };
}

/**
 * The card with the sections the user's template turns off removed — the same
 * sections the bot's card renderer skips, so a web card and a Telegram card of
 * one translation show the same parts.
 */
export function applyTemplateFields(output: TranslateOutput, fields: TemplateFields): TranslateOutput {
  const translations = Object.fromEntries(
    Object.entries(output.translations).map(([lang, translation]) => [
      lang,
      {
        ...translation,
        synonyms: fields.synonyms ? translation.synonyms : [],
        examples: fields.examples ? translation.examples : [],
        alternatives: fields.alternatives ? translation.alternatives : [],
        expressionType: fields.equivalentNote ? translation.expressionType : undefined,
        equivalentNote: fields.equivalentNote ? translation.equivalentNote : undefined,
        connotationWarning: fields.connotationWarning ? translation.connotationWarning : undefined,
      },
    ]),
  );
  return {
    ...output,
    nativeSynonyms: fields.synonyms ? output.nativeSynonyms : [],
    sourceUsage: output.sourceUsage
      ? {
          ...output.sourceUsage,
          synonyms: fields.synonyms ? output.sourceUsage.synonyms : [],
          examples: fields.examples ? output.sourceUsage.examples : [],
        }
      : output.sourceUsage,
    translations,
  };
}
