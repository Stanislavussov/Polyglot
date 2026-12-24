/** Languages the monster is recorded in: every interface language (a test compares the two). */
export const KIDS_VOICE_LANGS = ["cs", "de", "en", "es", "fr", "it", "kk", "pl", "pt", "ru", "uk"] as const;
export type KidsVoiceLang = (typeof KIDS_VOICE_LANGS)[number];

/** Joy at a right answer, in turn. */
export const KIDS_PRAISE = ["well-done", "great", "super", "right"] as const;
/** Greeting, what to do at each kind of step (`show` takes turns with `find`), a wrong tap, the end of a lesson and of a day. */
export type KidsLine =
  | "lets-play"
  | "meet"
  | "find"
  | "show"
  | "build"
  | "pairs"
  | "arrange"
  | "oops"
  | "you-did-it"
  | "bye"
  | (typeof KIDS_PRAISE)[number];

/**
 * What the monster says in the child's own language. What is learned stays English and in the teacher's voice, and never
 * shares a sentence with this one: toddlers learn a new word worse when languages mix around it. Spoken, so only here
 * and not among the interface texts: a changed line needs a new recording. No line may depend on the child's gender.
 * Full stops, not exclamation marks: the reader shouts those, and a shouted rule is not understood.
 */
export const KIDS_LINES: Record<KidsVoiceLang, Record<KidsLine, string>> = {
  cs: {
    "lets-play": "Ahoj, ahoj. Pojď si hrát.",
    meet: "Poslouchej a zopakuj.",
    find: "Poslouchej a ukaž obrázek.",
    build: "Poslouchej a vyber obrázek.",
    pairs: "Otáčej kartičky a najdi dvojici.",
    arrange: "Slož to popořadě.",
    oops: "Jejda. Zkus to znovu.",
    "you-did-it": "Hurá. Povedlo se.",
    show: "Kde to je? Ukaž.",
    "well-done": "Výborně.",
    great: "Skvěle.",
    super: "Paráda.",
    right: "Ano, správně.",
    bye: "Pro dnešek stačí. Uvidíme se zítra.",
  },
  de: {
    "lets-play": "Hallo, hallo. Komm, wir spielen.",
    meet: "Hör zu und sprich nach.",
    find: "Hör zu und zeig das Bild.",
    build: "Hör zu und wähle ein Bild.",
    pairs: "Dreh die Karten um und finde ein Paar.",
    arrange: "Bring alles in die richtige Reihenfolge.",
    oops: "Hoppla. Versuch es noch mal.",
    "you-did-it": "Hurra. Geschafft.",
    show: "Wo ist das? Zeig es mir.",
    "well-done": "Super gemacht.",
    great: "Toll.",
    super: "Klasse.",
    right: "Ja, richtig.",
    bye: "Genug für heute. Bis morgen.",
  },
  en: {
    "lets-play": "Hello, hello. Let's play.",
    meet: "Listen, and say it too.",
    find: "Listen, and show me the picture.",
    build: "Listen, and choose a picture.",
    pairs: "Turn the cards over and find a pair.",
    arrange: "Put them in order.",
    oops: "Oopsie. Try again.",
    "you-did-it": "Hooray. You did it.",
    show: "Where is it? Show me.",
    "well-done": "Well done.",
    great: "Great.",
    super: "Fantastic.",
    right: "Yes, that's right.",
    bye: "That's all for today. See you tomorrow.",
  },
  es: {
    "lets-play": "Hola, hola. Vamos a jugar.",
    meet: "Escucha y repite.",
    find: "Escucha y señala el dibujo.",
    build: "Escucha y elige un dibujo.",
    pairs: "Dale la vuelta a las cartas y busca la pareja.",
    arrange: "Ponlo en orden.",
    oops: "Uy. Prueba otra vez.",
    "you-did-it": "Hurra. Lo lograste.",
    show: "¿Dónde está? Enséñamelo.",
    "well-done": "Muy bien.",
    great: "Genial.",
    super: "Fantástico.",
    right: "Sí, eso es.",
    bye: "Por hoy ya está. Hasta mañana.",
  },
  fr: {
    "lets-play": "Coucou, coucou. Viens jouer.",
    meet: "Écoute et répète.",
    find: "Écoute et montre l'image.",
    build: "Écoute et choisis une image.",
    pairs: "Retourne les cartes et trouve la paire.",
    arrange: "Remets tout dans l'ordre.",
    oops: "Oups. Essaie encore.",
    "you-did-it": "Hourra. Tu as réussi.",
    show: "C'est où ? Montre-moi.",
    "well-done": "Bravo.",
    great: "Super.",
    super: "Génial.",
    right: "Oui, c'est ça.",
    bye: "C'est fini pour aujourd'hui. À demain.",
  },
  it: {
    "lets-play": "Ciao, ciao. Giochiamo.",
    meet: "Ascolta e ripeti.",
    find: "Ascolta e indica la figura.",
    build: "Ascolta e scegli una figura.",
    pairs: "Gira le carte e trova la coppia.",
    arrange: "Metti tutto in ordine.",
    oops: "Ops. Prova ancora.",
    "you-did-it": "Evviva. Ce l'hai fatta.",
    show: "Dov'è? Fammi vedere.",
    "well-done": "Benissimo.",
    great: "Fantastico.",
    super: "Ottimo.",
    right: "Sì, giusto.",
    bye: "Per oggi basta. A domani.",
  },
  kk: {
    "lets-play": "Сәлем, сәлем. Кел, ойнайық.",
    meet: "Тыңда да, қайтала.",
    find: "Тыңда да, суретті көрсет.",
    build: "Тыңда да, суретті таңда.",
    pairs: "Карталарды аш та, жұбын тап.",
    arrange: "Ретімен қой.",
    oops: "Ой-ой. Тағы байқап көр.",
    "you-did-it": "Алақай. Қолыңнан келді.",
    show: "Бұл қайда? Көрсет.",
    "well-done": "Жарайсың.",
    great: "Керемет.",
    super: "Тамаша.",
    right: "Иә, дұрыс.",
    bye: "Сау бол. Ертең ойнаймыз.",
  },
  pl: {
    "lets-play": "Hej, hej. Pobawmy się.",
    meet: "Posłuchaj i powtórz.",
    find: "Posłuchaj i pokaż obrazek.",
    build: "Posłuchaj i wybierz obrazek.",
    pairs: "Odkrywaj karty i znajdź parę.",
    arrange: "Ułóż wszystko po kolei.",
    oops: "Ojej. Spróbuj jeszcze raz.",
    "you-did-it": "Hurra. Udało się.",
    show: "Gdzie to jest? Pokaż.",
    "well-done": "Super.",
    great: "Świetnie.",
    super: "Wspaniale.",
    right: "Tak, dobrze.",
    bye: "Na dziś wystarczy. Do jutra.",
  },
  pt: {
    "lets-play": "Oi, oi. Vamos brincar.",
    meet: "Escute e repita.",
    find: "Escute e mostre a figura.",
    build: "Escute e escolha uma figura.",
    pairs: "Vire as cartas e encontre o par.",
    arrange: "Coloque em ordem.",
    oops: "Opa. Tente de novo.",
    "you-did-it": "Oba. Você conseguiu.",
    show: "Onde está? Mostre.",
    "well-done": "Muito bem.",
    great: "Que legal.",
    super: "Ótimo.",
    right: "Isso, acertou.",
    bye: "Por hoje chega. Até amanhã.",
  },
  ru: {
    "lets-play": "Привет-привет. Давай играть.",
    meet: "Послушай и повтори.",
    find: "Послушай и покажи картинку.",
    build: "Послушай и выбери картинку.",
    pairs: "Открывай карточки и найди пару.",
    arrange: "Собери по порядку.",
    oops: "Ой-ой. Попробуй ещё.",
    "you-did-it": "Ура. У тебя получилось.",
    show: "Где это? Покажи.",
    "well-done": "Молодец.",
    great: "Здорово.",
    super: "Отлично.",
    right: "Да, правильно.",
    bye: "На сегодня хватит. До завтра.",
  },
  uk: {
    "lets-play": "Привіт-привіт. Давай гратися.",
    meet: "Послухай і повтори.",
    find: "Послухай і покажи картинку.",
    build: "Послухай і вибери картинку.",
    pairs: "Відкривай картки і знайди пару.",
    arrange: "Склади по порядку.",
    oops: "Ой-ой. Спробуй ще.",
    "you-did-it": "Ура. У тебе вийшло.",
    show: "Де це? Покажи.",
    "well-done": "Молодець.",
    great: "Чудово.",
    super: "Супер.",
    right: "Так, правильно.",
    bye: "На сьогодні досить. До завтра.",
  },
};

export const lineClip = (lang: KidsVoiceLang, line: KidsLine): string => `${lang}/${line}`;

/** Every recording of the monster's lines: `public/kids/audio/<lang>/<line>.mp3`, made by `scripts/kids-lines.py`. */
export function kidsLineClips(): string[] {
  return KIDS_VOICE_LANGS.flatMap((lang) =>
    Object.keys(KIDS_LINES[lang]).map((line) => lineClip(lang, line as KidsLine)),
  );
}
