/**
 * The entry test: four gaps to fill at each level. A row is `level|sentence with ___|right|wrong|wrong`; the right answer
 * stands first here and is shuffled for the learner. Every wrong option must be impossible in its sentence, not just
 * less usual: a learner who is right and is told otherwise stops believing the test.
 */
import { CEFR_LEVELS, type CefrLevel } from "../../shared/cefr.js";

/** C2 is not asked: four gaps cannot tell it from a strong C1. */
export const PLACEMENT_LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const satisfies readonly CefrLevel[];
export type PlacementLevel = (typeof PLACEMENT_LEVELS)[number];

export interface PlacementQuestion {
  /** `en-B1-2`: stored with an answer, so rows are replaced in place and never reordered. */
  id: string;
  level: PlacementLevel;
  sentence: string;
  answer: string;
  wrong: readonly [string, string];
}

const ROWS: Readonly<Record<string, string>> = {
  en: `
A1|She ___ from Spain.|is|are|am
A1|I ___ two brothers.|have|has|am
A1|___ you like coffee?|Do|Does|Are
A1|There are three ___ on the table.|books|book|a book
A2|We ___ to the cinema last night.|went|go|have gone
A2|This bag is ___ than that one.|cheaper|cheap|the cheapest
A2|There isn't ___ milk in the fridge.|any|many|a
A2|He can ___ very well.|swim|swims|to swim
B1|I've lived here ___ 2015.|since|for|during
B1|If it ___ tomorrow, we'll stay at home.|rains|will rain|rained
B1|She asked me where ___.|I lived|did I live|do I live
B1|He's the man ___ sister works with me.|whose|who|which
B2|If I ___ about the meeting, I would have come.|had known|have known|would know
B2|I'm not used to ___ up so early.|getting|get|got
B2|The report ___ by Friday, so we can send it then.|will have been finished|will have finished|has been finishing
B2|You ___ have told me earlier, but you didn't.|should|must|can
C1|Hardly ___ the house when it began to rain.|had we left|we had left|have we left
C1|I'd rather you ___ anyone about this.|didn't tell|won't tell|to not tell
C1|The proposal was turned ___ because of the cost.|down|out|up
C1|She's good at her job, ___ a little impatient at times.|albeit|despite|however
`,
  de: `
A1|Ich ___ aus Italien.|komme|kommst|kommt
A1|Das ist ___ Frau.|eine|ein|einen
A1|Wir ___ heute keine Zeit.|haben|sind|hat
A1|Wo ___ du?|wohnst|wohne|wohnen
A2|Gestern ___ ich ins Kino gegangen.|bin|habe|werde
A2|Ich fahre mit ___ Bus zur Arbeit.|dem|den|der
A2|Dieses Auto ist ___ als meins.|schneller|schnell|am schnellsten
A2|Ich kann heute nicht kommen, ___ ich krank bin.|weil|denn|deshalb
B1|Wenn ich mehr Zeit ___, würde ich öfter lesen.|hätte|habe|haben
B1|Das ist der Mann, ___ ich geholfen habe.|dem|den|der
B1|Ich interessiere mich ___ Musik.|für|an|über
B1|Er lernt jeden Tag, ___ die Prüfung zu bestehen.|um|damit|für
B2|Das Haus ___ letztes Jahr renoviert.|wurde|wird|worden
B2|___ es stark regnete, gingen wir spazieren.|Obwohl|Trotz|Trotzdem
B2|Je länger ich hier wohne, ___ besser gefällt es mir.|desto|als|so
B2|Er tut so, als ___ er nichts gehört.|hätte|hat|wäre
C1|Die alte Regelung wurde ___ Kraft gesetzt.|außer|ohne|aus
C1|Der Minister sagte, er ___ davon nichts gewusst.|habe|sei|werde
C1|Die Aufgabe ist bis morgen ___.|zu erledigen|erledigen|erledigend
C1|Er hat die Nachteile ___ genommen, ohne zu protestieren.|in Kauf|in Acht|zu Rate
`,
  fr: `
A1|Elle ___ à Paris.|habite|habites|habitent
A1|Nous ___ une petite maison.|avons|avez|ont
A1|Il y a ___ pommes sur la table.|des|du|la
A1|Tu ___ du café ?|veux|veut|voulez
A2|Hier, je ___ au cinéma.|suis allé|ai allé|vais aller
A2|C'est Marie, ___ amie.|mon|ma|mes
A2|Ce livre est ___ intéressant que l'autre.|plus|très|mieux
A2|Je n'ai pas ___ voiture.|de|du|des
B1|Il faut que tu ___ à l'heure.|sois|es|seras
B1|Si j'avais le temps, je ___ plus souvent.|lirais|lirai|lis
B1|C'est le livre ___ je t'ai parlé.|dont|que|où
B1|Quand j'étais petit, je ___ au foot tous les jours.|jouais|joue|jouerai
B2|Si tu m'avais prévenu, je ___ venu.|serais|aurais|serai
B2|Bien qu'il ___ malade, il est allé travailler.|soit|est|était
B2|Elle est partie sans que je m'en ___.|aperçoive|aperçois|apercevais
B2|Les lettres que j'ai ___ sont sur la table.|écrites|écrit|écrits
C1|Quoi qu'il ___, nous partirons demain.|arrive|arrivera|arrivait
C1|Il a pris cette décision à mon ___.|insu|inconnu|ignorance
C1|___ de preuves, l'affaire a été classée.|Faute|Sans|Malgré
C1|Je crains qu'il ne ___ trop tard.|soit|est|sera
`,
  es: `
A1|Yo ___ de México.|soy|estoy|es
A1|___ casa es grande.|La|El|Los
A1|Mis padres ___ en Madrid.|viven|vive|vivimos
A1|¿Qué hora ___?|es|está|hace
A2|Ayer ___ al cine con Ana.|fui|voy|iré
A2|Mi hermano ___ en casa ahora.|está|es|hay
A2|Me ___ mucho los gatos.|gustan|gusta|gusto
A2|Este coche es ___ rápido que el tuyo.|más|muy|mejor
B1|Espero que ___ un buen viaje.|tengas|tienes|tendrás
B1|Cuando era niño, ___ al fútbol todos los días.|jugaba|juego|jugaré
B1|Llevo tres años ___ español.|estudiando|estudiar|estudiado
B1|Si tengo tiempo, te ___ mañana.|llamaré|llamaría|llamara
B2|Si lo ___ sabido, habría venido antes.|hubiera|había|habría
B2|No conozco a nadie que ___ tres idiomas.|hable|habla|hablará
B2|Me pidió que le ___ dinero.|prestara|prestaba|prestaría
B2|El puente ___ construido en 1950.|fue|estuvo|ha
C1|De ___ sabido, no habría dicho nada.|haberlo|habiéndolo|haya
C1|Ojalá me lo ___ dicho ayer.|hubieras|habías|habrías
C1|No es que no ___ ir, es que no puedo.|quiera|quiero|querré
C1|Hablaba en voz baja, no ___ que alguien nos oyera.|fuera|era|sería
`,
  it: `
A1|Io ___ italiano.|sono|sei|è
A1|___ libro è nuovo.|Il|Lo|La
A1|Noi ___ due figli.|abbiamo|avete|hanno
A1|Dove ___ tu?|abiti|abito|abita
A2|Ieri ___ al cinema.|sono andato|ho andato|andrò
A2|Mi ___ i gatti.|piacciono|piace|piaccio
A2|Vado ___ dentista.|dal|al|nel
A2|Questa borsa è più cara ___ quella.|di|che|da
B1|Voglio che tu ___ con me.|venga|vieni|verrai
B1|Se avessi tempo, ___ di più.|leggerei|leggerò|leggessi
B1|Da bambino ___ a calcio ogni giorno.|giocavo|gioco|giocherò
B1|È la ragazza di ___ ti ho parlato.|cui|che|quale
B2|Se me lo avessi detto, ___ venuto.|sarei|avrei|sarò
B2|Benché ___ stanco, è uscito.|fosse|era|sarebbe
B2|È meglio che tu ne ___ con lui.|parli|parlerai|parlare
B2|La casa ___ costruita nel 1920.|è stata|ha stato|sta
C1|Se solo me l'___ detto prima!|avessi|avevi|avresti
C1|___ io insista, lui dice sempre di no.|Per quanto|Anche se|Siccome
C1|È stato assunto, ___ non avesse esperienza.|sebbene|siccome|dato che
C1|Chi l'avrebbe ___ detto?|mai|più|ancora
`,
  pt: `
A1|Eu ___ do Brasil.|sou|estou|é
A1|___ casa é bonita.|A|O|Os
A1|Nós ___ dois filhos.|temos|têm|tenho
A1|Que horas ___?|são|é|estão
A2|Ontem ___ ao cinema com a Ana.|fui|vou|irei
A2|Este carro é ___ rápido do que o seu.|mais|muito|melhor
A2|Eu gosto ___ música.|de|a|por
A2|O banco ___ aberto agora.|está|é|são
B1|Espero que você ___ uma boa viagem.|tenha|tem|tinha
B1|Quando eu era criança, ___ futebol todos os dias.|jogava|jogo|jogarei
B1|Se eu tivesse tempo, ___ mais.|leria|lerei|leio
B1|Esta é a cidade ___ eu nasci.|onde|quem|qual
B2|Quando você ___ em casa amanhã, me ligue.|chegar|chega|chegou
B2|Se eu ___ sabido, teria vindo antes.|tivesse|tinha|teria
B2|Embora ___ cansado, ele saiu.|estivesse|estava|estaria
B2|A ponte ___ construída em 1950.|foi|esteve|tem
C1|Por mais que eu ___, ele não muda de ideia.|insista|insisto|insistirei
C1|É melhor vocês ___ agora, antes que seja tarde.|saírem|saiam|sairão
C1|Caso ele ___, avise-me.|venha|vem|vier
C1|Ele agiu como se nada ___ acontecido.|tivesse|tinha|teria
`,
  ru: `
A1|— Как тебя ___? — Анна.|зовут|зовёт|зову
A1|Это ___ книга.|моя|мой|моё
A1|Я ___ в Москве.|живу|живёт|жить
A1|У меня есть ___.|брат|брата|брату
A2|Вчера мы ___ в кино.|ходили|ходим|пойдём
A2|Я читаю интересную ___.|книгу|книга|книги
A2|Она старше ___ брата.|своего|свой|своему
A2|Я езжу на работу ___.|автобусом|автобус|автобуса
B1|Я уже ___ это письмо, можешь отправлять.|написал|напишу|пишу
B1|Если бы у меня было время, я бы ___ с вами.|пошёл|пойду|иду
B1|Мы ___ друг друга уже десять лет.|знаем|знакомы|познакомились
B1|Это дом, в ___ я вырос.|котором|который|которого
B2|___ домой, он сразу лёг спать.|Придя|Пришедшего|Пришёл
B2|Человек, ___ это письмо, не оставил подписи.|написавший|написанный|написав
B2|Билеты были ___ ещё вчера.|куплены|купленные|купив
B2|Несмотря ___ дождь, мы пошли гулять.|на|от|с
C1|Зря ты ему сказал: не ___ этого делать.|следовало|довелось|удалось
C1|Он говорил так тихо, что я ___ расслышал его слова.|едва|чуть не|вряд ли
C1|Проект закрыли ___ отсутствия денег.|ввиду|благодаря|вопреки
C1|Он пропустил мои слова мимо ___.|ушей|глаз|рук
`,
  uk: `
A1|— Як тебе ___? — Оксана.|звати|зве|зову
A1|Це ___ книжка.|моя|мій|моє
A1|Я ___ у Києві.|живу|живе|жити
A1|У мене є ___.|брат|брата|братові
A2|Учора ми ___ в кіно.|ходили|ходимо|підемо
A2|Я читаю цікаву ___.|книжку|книжка|книжки
A2|Я їжджу на роботу ___.|автобусом|автобус|автобуса
A2|Вона старша ___ мене.|за|ніж|як
B1|Я вже ___ цього листа, можеш надсилати.|написав|напишу|пишу
B1|Якби я мав час, я ___ б із вами.|пішов|піду|йду
B1|Ми ___ одне одного вже десять років.|знаємо|знайомі|познайомилися
B1|Це будинок, у ___ я виріс.|якому|який|якого
B2|___ додому, він одразу ліг спати.|Прийшовши|Прийшов|Прийти
B2|Людина, ___ написала цього листа, не підписалася.|яка|який|якій
B2|Квитки ___ ще вчора.|куплено|купуючи|купленими
B2|Незважаючи ___ дощ, ми пішли гуляти.|на|від|до
C1|Даремно ти йому сказав: не ___ цього робити.|слід було|довелося|вдалося
C1|Він говорив так тихо, що я ___ розчув його слова.|ледве|мало не|навряд чи
C1|Проєкт закрили з огляду ___ брак коштів.|на|до|від
C1|Він пропустив мої слова повз ___.|вуха|очі|руки
`,
  cs: `
A1|Já ___ z Prahy.|jsem|jsi|je
A1|To je ___ kniha.|moje|můj|mého
A1|Kde ___ ty?|bydlíš|bydlím|bydlí
A1|Mám ___.|bratra|bratr|bratrovi
A2|Včera jsme ___ do kina.|šli|jdeme|půjdeme
A2|Čtu zajímavou ___.|knihu|kniha|knihy
A2|Do práce jezdím ___.|autobusem|autobus|autobusu
A2|Je starší ___ já.|než|od|za
B1|Už jsem ten dopis ___, můžeš ho poslat.|napsal|napíšu|píšu
B1|Kdybych měl čas, ___ bych s vámi.|šel|půjdu|jdu
B1|To je dům, ve ___ jsem vyrostl.|kterém|který|kterého
B1|Těším se ___ víkend.|na|za|o
B2|Kdybys mi to včera ___, přišel bych.|řekl|řekneš|říct
B2|___ byl unavený, šel do práce.|Ačkoli|Navzdory|Přesto
B2|Čím víc čtu, ___ víc rozumím.|tím|než|jak
B2|Most byl ___ v roce 1950.|postaven|stavící|postavit
C1|Projekt byl ukončen pro ___ peněz.|nedostatek|nedostatku|nedostatkem
C1|Pustil to jedním ___ dovnitř a druhým ven.|uchem|okem|ústy
C1|Mluvil tak tiše, že jsem ho ___ slyšel.|sotva|málem|ledaže
C1|I ___ pršelo, koncert se uskuteční.|kdyby|aby|že
`,
  pl: `
A1|Ja ___ z Warszawy.|jestem|jesteś|jest
A1|To jest ___ książka.|moja|mój|moje
A1|Gdzie ___ ty?|mieszkasz|mieszkam|mieszka
A1|Mam ___.|brata|brat|bratu
A2|Wczoraj ___ do kina.|poszliśmy|idziemy|pójdziemy
A2|Czytam ciekawą ___.|książkę|książka|książki
A2|Jeżdżę do pracy ___.|autobusem|autobus|autobusu
A2|Ona jest starsza ___ mnie.|ode|niż|za
B1|Już ___ ten list, możesz go wysłać.|napisałem|napiszę|piszę
B1|Gdybym miał czas, ___ z wami.|poszedłbym|pójdę|poszedłem
B1|To jest dom, w ___ dorastałem.|którym|który|którego
B1|Interesuję się ___.|muzyką|muzykę|muzyki
B2|___ do domu, od razu położył się spać.|Wróciwszy|Wrócił|Wrócony
B2|___ był zmęczony, poszedł do pracy.|Chociaż|Pomimo|Jednak
B2|Im więcej czytam, ___ więcej rozumiem.|tym|niż|jak
B2|Ten most ___ w 1950 roku.|zbudowano|zbudowany|budując
C1|Puścił moje słowa mimo ___.|uszu|oczu|rąk
C1|Projekt zamknięto wobec ___ pieniędzy.|braku|brak|brakiem
C1|Mówił tak cicho, że ___ go słyszałem.|ledwo|omal nie|oby
C1|Niepotrzebnie mu to powiedziałeś: nie ___ tego robić.|trzeba było|udało się|dało się
`,
  kk: `
A1|Мен Алматыда ___.|тұрамын|тұрасың|тұрады
A1|Бұл — ___ кітабым.|менің|сенің|мен
A1|Сенің есімің ___?|кім|қайда|қашан
A1|Менде екі кітап ___.|бар|емес|барады
A2|Кеше біз киноға ___.|бардық|барамыз|барыңыз
A2|Мен қазір кітап ___.|оқып отырмын|оқып отырсың|оқып отыр
A2|Мен жұмысқа ___ барамын.|автобуспен|автобуста|автобусты
A2|Ол ___ үлкен.|менен|маған|мені
B1|Ертең уақытым болса, сендермен бірге ___.|барамын|бардым|барған
B1|Менің Астанаға ___ келеді.|барғым|баруды|барып
B1|Кеше жаңбыр жауды, ___ біз үйде қалдық.|сондықтан|өйткені|себебі
B1|Бұл — мен ___ үй.|өскен|өсемін|өсті
B2|Егер сен айтқан ___, мен келер едім.|болсаң|болсам|болдың
B2|Шаршағанына ___, ол жұмысқа кетті.|қарамастан|қарсы|дейін
B2|Бұл көпір 1950 жылы ___.|салынған|салған|салдырған
B2|Көп оқыған ___ көбірек түсінемін.|сайын|кейін|бұрын
C1|Ол менің сөзіме құлақ ___.|аспады|келмеді|алмады
C1|Ақша жетіспегендіктен жоба ___ қалды.|аяқсыз|қолсыз|тілсіз
C1|Ол бәрін қас пен ___ арасында бітірді.|көздің|қолдың|сөздің
C1|Сен келмейінше, біз ешқайда ___.|бармаймыз|барамыз|бардық
`,
};

/** Written or said aloud, one per learner, by the level the gaps gave. Asked in the language being learned. */
const OPEN_ROWS: Readonly<Record<string, readonly [simple: string, story: string, opinion: string]>> = {
  en: [
    "What do you do on a normal day?",
    "Tell us about a trip or a day you still remember. Why do you remember it?",
    "Is it better to live in a big city or in a small town? Explain why.",
  ],
  de: [
    "Was machst du an einem normalen Tag?",
    "Erzähl von einer Reise oder einem Tag, an den du dich noch erinnerst. Warum erinnerst du dich daran?",
    "Ist es besser, in einer Großstadt oder in einer Kleinstadt zu leben? Begründe deine Meinung.",
  ],
  fr: [
    "Que fais-tu pendant une journée normale ?",
    "Raconte un voyage ou une journée dont tu te souviens encore. Pourquoi t'en souviens-tu ?",
    "Vaut-il mieux vivre dans une grande ville ou dans une petite ville ? Explique pourquoi.",
  ],
  es: [
    "¿Qué haces en un día normal?",
    "Cuenta un viaje o un día que todavía recuerdas. ¿Por qué lo recuerdas?",
    "¿Es mejor vivir en una ciudad grande o en una pequeña? Explica por qué.",
  ],
  it: [
    "Che cosa fai in una giornata normale?",
    "Racconta un viaggio o una giornata che ricordi ancora. Perché te la ricordi?",
    "È meglio vivere in una grande città o in una piccola? Spiega perché.",
  ],
  pt: [
    "O que você faz em um dia normal?",
    "Conte uma viagem ou um dia de que você ainda se lembra. Por que você se lembra?",
    "É melhor morar em uma cidade grande ou em uma cidade pequena? Explique por quê.",
  ],
  ru: [
    "Что вы делаете в обычный день?",
    "Расскажите о поездке или о дне, который вы до сих пор помните. Почему он вам запомнился?",
    "Где лучше жить: в большом городе или в маленьком? Объясните почему.",
  ],
  uk: [
    "Що ви робите у звичайний день?",
    "Розкажіть про подорож або день, який ви досі пам'ятаєте. Чому він вам запам'ятався?",
    "Де краще жити: у великому місті чи в маленькому? Поясніть чому.",
  ],
  cs: [
    "Co děláte v běžný den?",
    "Vyprávějte o cestě nebo o dni, na který si dodnes pamatujete. Proč si ho pamatujete?",
    "Je lepší žít ve velkém městě, nebo v malém? Vysvětlete proč.",
  ],
  pl: [
    "Co robisz w zwykły dzień?",
    "Opowiedz o podróży albo o dniu, który do dziś pamiętasz. Dlaczego go pamiętasz?",
    "Lepiej mieszkać w dużym mieście czy w małym? Wyjaśnij dlaczego.",
  ],
  kk: [
    "Әдеттегі күні не істейсіз?",
    "Әлі күнге дейін есіңізде қалған сапар немесе күн туралы айтып беріңіз. Ол неге есіңізде қалды?",
    "Үлкен қалада тұрған жақсы ма, әлде кішкентай қалада ма? Неге екенін түсіндіріңіз.",
  ],
};

export const PLACEMENT_LANGUAGES: readonly string[] = Object.keys(ROWS);

export function placementQuestions(lang: string, level: PlacementLevel): PlacementQuestion[] {
  const rows = (ROWS[lang] ?? "").trim().split("\n");
  return rows
    .filter((row) => row.startsWith(`${level}|`))
    .map((row, index) => {
      const [, sentence = "", answer = "", first = "", second = ""] = row.split("|");
      return { id: `${lang}-${level}-${index + 1}`, level, sentence, answer, wrong: [first, second] };
    });
}

/** Null for a language without a test. Up to A2 a simple question, at B1 a story, above it an opinion. */
export function openPlacementQuestion(lang: string, level: PlacementLevel): string | null {
  const step = CEFR_LEVELS.indexOf(level);
  return OPEN_ROWS[lang]?.[step <= 1 ? 0 : step === 2 ? 1 : 2] ?? null;
}
