/** Languages the monster is recorded in: every interface language (a test compares the two). */
export const KIDS_VOICE_LANGS = ["cs", "de", "en", "es", "fr", "it", "kk", "pl", "pt", "ru", "uk"] as const;
export type KidsVoiceLang = (typeof KIDS_VOICE_LANGS)[number];

/** Greeting, what to do at each kind of step, a wrong tap, the end of a lesson. */
export type KidsLine = "lets-play" | "meet" | "find" | "build" | "pairs" | "arrange" | "oops" | "you-did-it";

/**
 * What the monster says in the child's own language. What is learned stays English and in the teacher's voice, and never
 * shares a sentence with this one: toddlers learn a new word worse when languages mix around it. Spoken, so only here
 * and not among the interface texts: a changed line needs a new recording. No line may depend on the child's gender.
 */
export const KIDS_LINES: Record<KidsVoiceLang, Record<KidsLine, string>> = {
  cs: {
    "lets-play": "Ahoj, ahoj! Pojď si hrát!",
    meet: "Poslouchej a opakuj!",
    find: "Poslouchej a najdi!",
    build: "Poslouchej a doplň obrázky!",
    pairs: "Kuk! Najdi dvojici!",
    arrange: "Slož to popořadě!",
    oops: "Jejda! Zkus to znovu!",
    "you-did-it": "Hurá! Povedlo se!",
  },
  de: {
    "lets-play": "Hallo, hallo! Komm, wir spielen!",
    meet: "Hör zu und sprich nach!",
    find: "Hör zu und finde es!",
    build: "Hör zu und setz die Bilder ein!",
    pairs: "Kuckuck! Finde ein Paar!",
    arrange: "Bring alles in die richtige Reihenfolge!",
    oops: "Hoppla! Versuch es noch mal!",
    "you-did-it": "Hurra! Geschafft!",
  },
  en: {
    "lets-play": "Hello, hello! Let's play!",
    meet: "Listen and say it too!",
    find: "Listen and find it!",
    build: "Listen and put the pictures in!",
    pairs: "Peekaboo! Find two the same!",
    arrange: "Put them in order!",
    oops: "Oopsie! Try again!",
    "you-did-it": "Hooray! You did it!",
  },
  es: {
    "lets-play": "¡Hola, hola! ¡Vamos a jugar!",
    meet: "¡Escucha y repite!",
    find: "¡Escucha y busca!",
    build: "¡Escucha y pon los dibujos!",
    pairs: "¡Cucú! ¡Encuentra la pareja!",
    arrange: "¡Ponlo en orden!",
    oops: "¡Uy! ¡Prueba otra vez!",
    "you-did-it": "¡Hurra! ¡Lo lograste!",
  },
  fr: {
    "lets-play": "Coucou, coucou ! Viens jouer !",
    meet: "Écoute et répète !",
    find: "Écoute et trouve !",
    build: "Écoute et place les images !",
    pairs: "Coucou ! Trouve la paire !",
    arrange: "Remets tout dans l'ordre !",
    oops: "Oups ! Essaie encore !",
    "you-did-it": "Hourra ! Tu as réussi !",
  },
  it: {
    "lets-play": "Ciao, ciao! Giochiamo!",
    meet: "Ascolta e ripeti!",
    find: "Ascolta e trova!",
    build: "Ascolta e metti le figure!",
    pairs: "Cucù! Trova la coppia!",
    arrange: "Metti tutto in ordine!",
    oops: "Ops! Prova ancora!",
    "you-did-it": "Evviva! Ce l'hai fatta!",
  },
  kk: {
    "lets-play": "Сәлем, сәлем! Кел, ойнайық!",
    meet: "Тыңда да, қайтала!",
    find: "Тыңда да, тап!",
    build: "Тыңда да, суреттерді қой!",
    pairs: "Кәне, жұбын тап!",
    arrange: "Ретімен қой!",
    oops: "Ой-ой! Тағы байқап көр!",
    "you-did-it": "Алақай! Қолыңнан келді!",
  },
  pl: {
    "lets-play": "Hej, hej! Pobawmy się!",
    meet: "Posłuchaj i powtórz!",
    find: "Posłuchaj i znajdź!",
    build: "Posłuchaj i wstaw obrazki!",
    pairs: "A kuku! Znajdź parę!",
    arrange: "Ułóż wszystko po kolei!",
    oops: "Ojej! Spróbuj jeszcze raz!",
    "you-did-it": "Hurra! Udało się!",
  },
  pt: {
    "lets-play": "Oi, oi! Vamos brincar!",
    meet: "Escute e repita!",
    find: "Escute e encontre!",
    build: "Escute e coloque as figuras!",
    pairs: "Achou! Encontre o par!",
    arrange: "Coloque em ordem!",
    oops: "Opa! Tente de novo!",
    "you-did-it": "Oba! Você conseguiu!",
  },
  ru: {
    "lets-play": "Привет-привет! Давай играть!",
    meet: "Слушай и повторяй!",
    find: "Слушай и найди!",
    build: "Слушай и расставь картинки!",
    pairs: "Ку-ку! Найди пару!",
    arrange: "Собери по порядку!",
    oops: "Ой-ой! Попробуй ещё!",
    "you-did-it": "Ура! У тебя получилось!",
  },
  uk: {
    "lets-play": "Привіт-привіт! Давай гратися!",
    meet: "Слухай і повторюй!",
    find: "Слухай і знайди!",
    build: "Слухай і розстав картинки!",
    pairs: "Ку-ку! Знайди пару!",
    arrange: "Склади по порядку!",
    oops: "Ой-ой! Спробуй ще!",
    "you-did-it": "Ура! У тебе вийшло!",
  },
};

export const lineClip = (lang: KidsVoiceLang, line: KidsLine): string => `${lang}/${line}`;

/** Every recording of the monster's lines: `public/kids/audio/<lang>/<line>.mp3`, made by `scripts/kids-lines.py`. */
export function kidsLineClips(): string[] {
  return KIDS_VOICE_LANGS.flatMap((lang) =>
    Object.keys(KIDS_LINES[lang]).map((line) => lineClip(lang, line as KidsLine)),
  );
}
