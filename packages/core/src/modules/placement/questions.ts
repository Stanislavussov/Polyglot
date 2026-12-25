/**
 * The entry test: six gaps to fill at each level. A row is `level|kind|sentence with ___|right|wrong|wrong`; the right
 * answer stands first here and is shuffled for the learner. Every wrong option must be impossible in its sentence, not
 * just less usual: a learner who is right and is told otherwise stops believing the test. The words around the gap are
 * simpler than what is asked, so a learner fails on that and on nothing else.
 *
 * Kinds: `w` a word, `c` a collocation, `p` a phrase or idiom, `g` grammar. Two thirds are not grammar on purpose: four
 * gaps on tenses alone read as a school exam and say little about the words a learner has (owner, 2026-12-25).
 */
import { CEFR_LEVELS, type CefrLevel } from "../../shared/cefr.js";

/** C2 is not asked: six gaps cannot tell it from a strong C1. */
export const PLACEMENT_LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const satisfies readonly CefrLevel[];
export type PlacementLevel = (typeof PLACEMENT_LEVELS)[number];

export interface PlacementQuestion {
  /** `en-B1-w2`: stored with an answer, so rows are replaced in place and never reordered within their kind. */
  id: string;
  level: PlacementLevel;
  sentence: string;
  answer: string;
  wrong: readonly [string, string];
}

const ROWS: Readonly<Record<string, string>> = {
  en: `
A1|w|I'm hungry. Let's ___ something.|eat|read|wear
A1|g|She ___ from Spain.|is|are|am
A1|p|— Thank you! — ___.|You're welcome|Yes, please|Nice to meet you
A1|w|My mother's brother is my ___.|uncle|aunt|cousin
A1|c|I usually ___ breakfast at seven.|have|go|play
A1|g|___ you like coffee?|Do|Does|Are
A2|w|It's raining. Take your ___.|umbrella|sunglasses|pillow
A2|g|We ___ to the cinema last night.|went|go|have gone
A2|p|— I have an exam tomorrow. — ___!|Good luck|Well done|Happy birthday
A2|w|The train is late, so we have to ___.|wait|win|borrow
A2|c|Don't worry, everybody ___ mistakes.|makes|does|takes
A2|g|This bag is ___ than that one.|cheaper|cheap|the cheapest
B1|w|I took the shoes back to the shop and got a full ___.|refund|receipt|bill
B1|g|I've lived here ___ 2015.|since|for|during
B1|p|— Shall we eat out tonight? — ___? I don't feel like cooking.|Why not|What for|How come
B1|w|It's too expensive. I can't ___ it.|afford|spend|save
B1|c|Please ___ attention to the signs.|pay|make|do
B1|g|If it ___ tomorrow, we'll stay at home.|rains|will rain|rained
B2|w|The meeting was ___ until next week because the manager was ill.|postponed|dismissed|fulfilled
B2|g|If I ___ about the meeting, I would have come.|had known|have known|would know
B2|p|I'm not joking, and I'm not pulling your ___.|leg|arm|nose
B2|w|He never admits he's wrong. He's so ___.|stubborn|generous|reliable
B2|c|The new law will ___ into effect in May.|come|get|make
B2|g|I'm not used to ___ up so early.|getting|get|got
C1|w|The rule is so ___ that everyone understands it differently.|ambiguous|explicit|thorough
C1|g|Hardly ___ the house when it began to rain.|had we left|we had left|have we left
C1|p|He often exaggerates, so take his stories with a pinch of ___.|salt|sugar|pepper
C1|w|His excuse wasn't very ___: nobody believed him.|plausible|gullible|eligible
C1|c|The company has to ___ with strict safety rules.|comply|obey|adhere
C1|g|I'd rather you ___ anyone about this.|didn't tell|won't tell|to not tell
`,
  de: `
A1|w|Ich habe Hunger. Ich möchte etwas ___.|essen|lesen|tragen
A1|g|Ich ___ aus Italien.|komme|kommst|kommt
A1|p|— Danke! — ___!|Bitte|Hallo|Prost
A1|w|Der Bruder meiner Mutter ist mein ___.|Onkel|Opa|Cousin
A1|c|Am Wochenende ___ ich gern Fahrrad.|fahre|gehe|spiele
A1|g|Wir ___ heute keine Zeit.|haben|sind|hat
A2|w|Es regnet. Nimm den ___ mit.|Regenschirm|Kühlschrank|Löffel
A2|g|Gestern ___ ich ins Kino gegangen.|bin|habe|werde
A2|p|— Ich habe morgen eine Prüfung. — ___!|Viel Glück|Gute Besserung|Guten Appetit
A2|w|Der Zug hat Verspätung, wir müssen noch ___.|warten|gewinnen|kochen
A2|c|Die Kinder müssen noch Hausaufgaben ___.|machen|nehmen|spielen
A2|g|Ich kann heute nicht kommen, ___ ich krank bin.|weil|denn|deshalb
B1|w|Das ist zu teuer, das kann ich mir nicht ___.|leisten|ausgeben|wechseln
B1|g|Wenn ich mehr Zeit ___, würde ich öfter lesen.|hätte|habe|haben
B1|p|— Stört es dich, wenn ich das Fenster aufmache? — Nein, das ist mir ___.|egal|schade|leid
B1|w|Die Schuhe sind mir zu klein. Ich möchte sie ___.|umtauschen|umziehen|umsteigen
B1|c|Wir müssen heute eine Entscheidung ___.|treffen|machen|geben
B1|g|Ich interessiere mich ___ Musik.|für|an|über
B2|w|Die Sitzung wurde auf nächste Woche ___.|verschoben|versäumt|verzichtet
B2|g|___ es stark regnete, gingen wir spazieren.|Obwohl|Trotz|Trotzdem
B2|p|Viel Erfolg morgen, ich drücke dir die ___!|Daumen|Hände|Finger
B2|w|Er gibt nie zu, dass er unrecht hat. Er ist sehr ___.|stur|großzügig|zuverlässig
B2|c|Das neue Gesetz tritt im Mai in ___.|Kraft|Macht|Stärke
B2|g|Je länger ich hier wohne, ___ besser gefällt es mir.|desto|als|so
C1|w|Die Regel ist so ___ formuliert, dass jeder sie anders versteht.|missverständlich|eindeutig|anschaulich
C1|g|Der Minister sagte, er ___ davon nichts gewusst.|habe|sei|werde
C1|p|Er hat die Nachteile ___ genommen, ohne zu protestieren.|in Kauf|in Acht|zu Rate
C1|w|Seine Ausrede war nicht ___: Niemand hat sie geglaubt.|glaubwürdig|gutgläubig|gläubig
C1|c|Seine Aussage stellt das ganze Projekt ___ Frage.|in|zur|auf
C1|g|Die Aufgabe ist bis morgen ___.|zu erledigen|erledigen|erledigend
`,
  fr: `
A1|w|J'ai faim. Je veux ___ quelque chose.|manger|lire|porter
A1|g|Elle ___ à Paris.|habite|habites|habitent
A1|p|— Merci ! — ___ !|De rien|Bonjour|Enchanté
A1|w|Le frère de ma mère est mon ___.|oncle|cousin|grand-père
A1|c|Le matin, je ___ une douche.|prends|fais|mets
A1|g|Nous ___ une petite maison.|avons|avez|ont
A2|w|Il pleut. Prends ton ___.|parapluie|frigo|oreiller
A2|g|Hier, je ___ au cinéma.|suis allé|ai allé|vais aller
A2|p|— J'ai un examen demain. — ___ !|Bon courage|Bon appétit|Bon anniversaire
A2|w|Le train est en retard, il faut ___.|attendre|gagner|cuisiner
A2|c|Je peux ___ une question ?|poser|demander|mettre
A2|g|Ce livre est ___ intéressant que l'autre.|plus|très|mieux
B1|w|C'est trop cher, je n'ai pas les ___ de l'acheter.|moyens|prix|comptes
B1|g|Il faut que tu ___ à l'heure.|sois|es|seras
B1|p|— Ça te dérange si j'ouvre la fenêtre ? — Non, ça m'est ___.|égal|grave|mal
B1|w|Ces chaussures sont trop petites. Je voudrais les ___.|échanger|déménager|annuler
B1|c|Il faut ___ attention à la marche.|faire|prendre|payer
B1|g|C'est le livre ___ je t'ai parlé.|dont|que|où
B2|w|La réunion a été ___ à la semaine prochaine.|reportée|rapportée|emportée
B2|g|Si tu m'avais prévenu, je ___ venu.|serais|aurais|serai
B2|p|Je n'ai pas encore décidé. La nuit porte ___.|conseil|secours|réponse
B2|w|Il n'admet jamais qu'il a tort. Il est vraiment ___.|têtu|généreux|fiable
B2|c|La nouvelle loi entrera en ___ au mois de mai.|vigueur|force|pouvoir
B2|g|Bien qu'il ___ malade, il est allé travailler.|soit|est|était
C1|w|La règle est si ___ que chacun la comprend autrement.|ambiguë|explicite|limpide
C1|g|Quoi qu'il ___, nous partirons demain.|arrive|arrivera|arrivait
C1|p|Ne vends pas la peau de l'___ avant de l'avoir tué.|ours|âne|agneau
C1|w|Son excuse n'était guère ___ : personne n'y a cru.|crédible|crédule|redevable
C1|c|Ses paroles remettent tout le projet en ___.|cause|faute|compte
C1|g|Je crains qu'il ne ___ trop tard.|soit|est|sera
`,
  es: `
A1|w|Tengo hambre. Quiero ___ algo.|comer|leer|llevar
A1|g|Yo ___ de México.|soy|estoy|es
A1|p|— ¡Gracias! — ¡___!|De nada|Por favor|Mucho gusto
A1|w|El hermano de mi madre es mi ___.|tío|primo|abuelo
A1|c|Por la mañana me ___ los dientes.|lavo|hago|pongo
A1|g|Mis padres ___ en Madrid.|viven|vive|vivimos
A2|w|Está lloviendo. Lleva el ___.|paraguas|frigorífico|tenedor
A2|g|Ayer ___ al cine con Ana.|fui|voy|iré
A2|p|— Mañana tengo un examen. — ¡___!|Buena suerte|Buen provecho|Feliz cumpleaños
A2|w|El tren llega tarde, tenemos que ___.|esperar|ganar|cocinar
A2|c|¿Puedo ___ una pregunta?|hacer|preguntar|poner
A2|g|Me ___ mucho los gatos.|gustan|gusta|gusto
B1|w|Es demasiado caro, no me lo puedo ___.|permitir|gastar|costar
B1|g|Espero que ___ un buen viaje.|tengas|tienes|tendrás
B1|p|— ¿Te molesta si abro la ventana? — No, me da ___.|igual|miedo|bien
B1|w|Estos zapatos me quedan pequeños. Quiero ___.|cambiarlos|mudarlos|cancelarlos
B1|c|Hoy tenemos que ___ una decisión.|tomar|hacer|dar
B1|g|Llevo tres años ___ español.|estudiando|estudiar|estudiado
B2|w|La reunión se ha ___ hasta la semana que viene.|aplazado|despedido|cumplido
B2|g|Si lo ___ sabido, habría venido antes.|hubiera|había|habría
B2|p|No me tomes el ___, que hablo en serio.|pelo|brazo|ojo
B2|w|Nunca admite que se equivoca. Es muy ___.|terco|generoso|fiable
B2|c|La nueva ley entrará en ___ en mayo.|vigor|fuerza|valor
B2|g|Me pidió que le ___ dinero.|prestara|prestaba|prestaría
C1|w|La norma es tan ___ que cada uno la entiende a su manera.|ambigua|explícita|tajante
C1|g|De ___ sabido, no habría dicho nada.|haberlo|habiéndolo|haya
C1|p|Se fue por las ___ y no contestó a la pregunta.|ramas|hojas|raíces
C1|w|Su excusa no era nada ___: nadie le creyó.|verosímil|crédula|susceptible
C1|c|Sus palabras han ___ en entredicho todo el proyecto.|puesto|hecho|dado
C1|g|No es que no ___ ir, es que no puedo.|quiera|querer|querré
`,
  it: `
A1|w|Ho fame. Voglio ___ qualcosa.|mangiare|leggere|portare
A1|g|Io ___ italiano.|sono|sei|è
A1|p|— Grazie! — ___!|Prego|Buongiorno|Permesso
A1|w|Il fratello di mia madre è mio ___.|zio|cugino|nonno
A1|c|La mattina ___ colazione alle sette.|faccio|metto|vado
A1|g|Noi ___ due figli.|abbiamo|avete|hanno
A2|w|Piove. Prendi l'___.|ombrello|armadio|aereo
A2|g|Ieri ___ al cinema.|sono andato|ho andato|andrò
A2|p|— Domani ho un esame. — ___!|In bocca al lupo|Buon appetito|Buon compleanno
A2|w|Il treno è in ritardo, dobbiamo ___.|aspettare|vincere|cucinare
A2|c|Posso ___ una domanda?|fare|chiedere|mettere
A2|g|Questa borsa è più cara ___ quella.|di|che|da
B1|w|È troppo caro, non me lo posso ___.|permettere|spendere|costare
B1|g|Voglio che tu ___ con me.|venga|vieni|verrai
B1|p|— Ti dà fastidio se apro la finestra? — No, per me è ___.|uguale|peccato|male
B1|w|Queste scarpe sono troppo piccole. Vorrei ___.|cambiarle|traslocarle|annullarle
B1|c|Oggi dobbiamo ___ una decisione.|prendere|fare|dare
B1|g|È la ragazza di ___ ti ho parlato.|cui|che|quale
B2|w|La riunione è stata ___ alla settimana prossima.|rimandata|ricordata|rinunciata
B2|g|Se me lo avessi detto, ___ venuto.|sarei|avrei|sarò
B2|p|Non prendermi in ___, dico sul serio!|giro|gioco|aria
B2|w|Non ammette mai di avere torto. È proprio ___.|testardo|generoso|affidabile
B2|c|La nuova legge entrerà in ___ a maggio.|vigore|forza|potere
B2|g|Benché ___ stanco, è uscito.|fosse|era|sarebbe
C1|w|La norma è così ___ che ognuno la interpreta a modo suo.|ambigua|esplicita|inequivocabile
C1|g|Se solo me l'___ detto prima!|avessi|abbia|avresti
C1|p|Non menare il can per l'___: rispondi alla domanda!|aia|aria|orto
C1|w|La sua scusa era poco ___: nessuno gli ha creduto.|credibile|credula|suscettibile
C1|c|Bisogna ___ conto di tutti i dettagli.|tenere|prendere|mettere
C1|g|___ io insista, lui dice sempre di no.|Per quanto|Dato che|Siccome
`,
  pt: `
A1|w|Estou com fome. Quero ___ alguma coisa.|comer|ler|vestir
A1|g|Eu ___ do Brasil.|sou|estou|é
A1|p|— Obrigada! — ___!|De nada|Com licença|Muito prazer
A1|w|O irmão da minha mãe é meu ___.|tio|primo|avô
A1|c|De manhã eu ___ banho.|tomo|faço|ponho
A1|g|Nós ___ dois filhos.|temos|têm|tenho
A2|w|Está chovendo. Leve o ___.|guarda-chuva|guarda-roupa|garfo
A2|g|Ontem ___ ao cinema com a Ana.|fui|vou|irei
A2|p|— Amanhã tenho uma prova. — ___!|Boa sorte|Bom apetite|Feliz aniversário
A2|w|O trem está atrasado, temos que ___.|esperar|ganhar|cozinhar
A2|c|Posso ___ uma pergunta?|fazer|perguntar|pôr
A2|g|Eu gosto ___ música.|de|a|por
B1|w|É caro demais, não tenho ___ de comprar.|condições|preços|contas
B1|g|Espero que você ___ uma boa viagem.|tenha|tem|tinha
B1|p|— Você se importa se eu abrir a janela? — Não, para mim tanto ___.|faz|dá|vai
B1|w|Estes sapatos estão pequenos em mim. Quero ___.|trocá-los|cancelá-los|convidá-los
B1|c|Hoje precisamos ___ uma decisão.|tomar|fazer|dar
B1|g|Se eu tivesse tempo, ___ mais.|leria|lerei|leio
B2|w|A reunião foi ___ para a semana que vem.|adiada|demitida|cumprida
B2|g|Se eu ___ sabido, teria vindo antes.|tivesse|tinha|teria
B2|p|Ele não apareceu e me deixou na ___.|mão|perna|cabeça
B2|w|Ele nunca admite que está errado. É muito ___.|teimoso|generoso|confiável
B2|c|A nova lei entra em ___ em maio.|vigor|força|poder
B2|g|Quando você ___ em casa amanhã, me ligue.|chegar|chega|chegou
C1|w|A norma é tão ___ que cada um a entende de um jeito.|ambígua|explícita|inequívoca
C1|g|Por mais que eu ___, ele não muda de ideia.|insista|insistindo|insistirei
C1|p|Ele só ficou enchendo ___ e não respondeu à pergunta.|linguiça|sopa|queijo
C1|w|A desculpa dele não era nada ___: ninguém acreditou.|verossímil|crédula|suscetível
C1|c|É preciso ___ em conta todos os detalhes.|levar|fazer|dar
C1|g|É melhor vocês ___ agora, antes que seja tarde.|saírem|saiam|sairão
`,
  ru: `
A1|w|Я хочу есть. Давай купим ___.|хлеб|книгу|стул
A1|g|— Как тебя ___? — Анна.|зовут|зовёт|зову
A1|p|— Спасибо! — ___!|Пожалуйста|Здравствуйте|Извините
A1|w|Брат моей мамы — мой ___.|дядя|дедушка|племянник
A1|c|Утром я ___ зубы.|чищу|стираю|убираю
A1|g|Я ___ в Москве.|живу|живёт|жить
A2|w|Идёт дождь. Возьми ___.|зонт|холодильник|подушку
A2|g|Вчера мы ___ в кино.|ходили|ходим|пойдём
A2|p|— У меня завтра экзамен. — ___!|Удачи|Приятного аппетита|С днём рождения
A2|w|Поезд опаздывает, надо ___.|подождать|победить|постирать
A2|c|Можно ___ вопрос?|задать|спросить|сделать
A2|g|Я читаю интересную ___.|книгу|книга|книги
B1|w|Это слишком дорого, я не могу себе этого ___.|позволить|потратить|заплатить
B1|g|Если бы у меня было время, я бы ___ с вами.|пошёл|пойду|иду
B1|p|— Ты не против, если я открою окно? — Нет, мне всё ___.|равно|жаль|нужно
B1|w|Ботинки мне малы. Я хочу их ___.|обменять|обмануть|отменить
B1|c|Сегодня нам нужно ___ решение.|принять|сделать|взять
B1|g|Это дом, в ___ я вырос.|котором|который|которого
B2|w|Собрание ___ на следующую неделю.|перенесли|перебили|пересадили
B2|g|___ домой, он сразу лёг спать.|Придя|Пришедшего|Пришёл
B2|p|Я не шучу и не вожу тебя за ___.|нос|ухо|руку
B2|w|Он никогда не признаёт, что неправ. Он очень ___.|упрямый|щедрый|надёжный
B2|c|Новый закон ___ в силу в мае.|вступит|придёт|встанет
B2|g|Билеты были ___ ещё вчера.|куплены|купили|купив
C1|w|Правило сформулировано так ___, что каждый понимает его по-своему.|расплывчато|однозначно|наглядно
C1|g|Зря ты ему сказал: не ___ этого делать.|следовало|довелось|удалось
C1|p|Он пропустил мои слова мимо ___.|ушей|глаз|рук
C1|w|Его отговорка была совсем не ___: никто не поверил.|правдоподобной|доверчивой|легковерной
C1|c|Его слова ___ под сомнение весь проект.|ставят|кладут|ведут
C1|g|Он говорил так тихо, что я ___ расслышал его слова.|едва|чуть не|вряд ли
`,
  uk: `
A1|w|Я хочу їсти. Купімо ___.|хліб|книжку|стілець
A1|g|— Як тебе ___? — Оксана.|звати|зве|зову
A1|p|— Дякую! — ___!|Будь ласка|Добрий день|Вибачте
A1|w|Брат моєї мами — мій ___.|дядько|дідусь|племінник
A1|c|Вранці я ___ зуби.|чищу|перу|прибираю
A1|g|Я ___ у Києві.|живу|живе|жити
A2|w|Іде дощ. Візьми ___.|парасольку|холодильник|подушку
A2|g|Учора ми ___ в кіно.|ходили|ходимо|підемо
A2|p|— У мене завтра іспит. — ___!|Хай щастить|Смачного|З днем народження
A2|w|Потяг запізнюється, треба ___.|зачекати|перемогти|випрати
A2|c|Можна ___ запитання?|поставити|запитати|покласти
A2|g|Вона старша ___ мене.|за|ніж|як
B1|w|Це задорого, я не можу собі цього ___.|дозволити|витратити|заплатити
B1|g|Якби я мав час, я ___ б із вами.|пішов|піду|йду
B1|p|— Ти не проти, якщо я відчиню вікно? — Ні, мені ___.|байдуже|шкода|треба
B1|w|Черевики мені замалі. Я хочу їх ___.|обміняти|обманути|скасувати
B1|c|Сьогодні нам треба ___ рішення.|ухвалити|зробити|взяти
B1|g|Це будинок, у ___ я виріс.|якому|який|якого
B2|w|Збори ___ на наступний тиждень.|перенесли|перебили|пересадили
B2|g|___ додому, він одразу ліг спати.|Прийшовши|Прийшов|Прийти
B2|p|Я не жартую і не воджу тебе за ___.|ніс|вухо|руку
B2|w|Він ніколи не визнає, що помилився. Він дуже ___.|впертий|щедрий|надійний
B2|c|Новий закон набуде ___ у травні.|чинності|влади|уваги
B2|g|Незважаючи ___ дощ, ми пішли гуляти.|на|від|до
C1|w|Правило сформульоване так ___, що кожен розуміє його по-своєму.|розпливчасто|однозначно|наочно
C1|g|Даремно ти йому сказав: не ___ цього робити.|слід було|довелося|вдалося
C1|p|Він пропустив мої слова повз ___.|вуха|очі|руки
C1|w|Його відмовка була зовсім не ___: ніхто не повірив.|правдоподібною|довірливою|легковірною
C1|c|Його слова ___ під сумнів увесь проєкт.|ставлять|кладуть|ведуть
C1|g|Він говорив так тихо, що я ___ розчув його слова.|ледве|мало не|навряд чи
`,
  cs: `
A1|w|Mám hlad. Chci něco ___.|jíst|číst|nosit
A1|g|Já ___ z Prahy.|jsem|jsi|je
A1|p|— Děkuju! — ___!|Není zač|Dobrý den|Dobrou chuť
A1|w|Bratr mojí maminky je můj ___.|strýc|dědeček|synovec
A1|c|Ráno si ___ zuby.|čistím|peru|vařím
A1|g|Já bydlím v Brně. A kde ___ ty?|bydlíš|bydlím|bydlí
A2|w|Prší. Vezmi si ___.|deštník|ledničku|polštář
A2|g|Včera jsme ___ do kina.|šli|jdeme|půjdeme
A2|p|— Zítra mám zkoušku. — ___!|Hodně štěstí|Dobrou chuť|Veselé Vánoce
A2|w|Vlak má zpoždění, musíme ___.|počkat|vyhrát|uvařit
A2|c|Můžu ___ otázku?|položit|zeptat|stavět
A2|g|Je starší ___ já.|než|od|za
B1|w|Je to moc drahé, to si nemůžu ___.|dovolit|utratit|stát
B1|g|Kdybych měl čas, ___ bych s vámi.|šel|půjdu|jdu
B1|p|— Vadí ti, když otevřu okno? — Ne, je mi to ___.|jedno|líto|zima
B1|w|Ty boty jsou mi malé. Chci je ___.|vyměnit|přestěhovat|zrušit
B1|c|Dávej ___, jede auto!|pozor|pozornost|strach
B1|g|Těším se ___ víkend.|na|za|o
B2|w|Schůzku jsme ___ na příští týden.|přesunuli|přerušili|přesvědčili
B2|g|Kdybys mi to včera ___, přišel bych.|řekl|řekneš|říct
B2|p|Nedělám si legraci, netahám tě za ___.|nos|ucho|ruku
B2|w|Nikdy nepřizná, že nemá pravdu. Je hrozně ___.|tvrdohlavý|štědrý|spolehlivý
B2|c|Nový zákon vstoupí v ___ v květnu.|platnost|sílu|moc
B2|g|___ byl unavený, šel do práce.|Ačkoli|Navzdory|Přesto
C1|w|Pravidlo je tak ___, že si ho každý vykládá po svém.|nejednoznačné|výstižné|srozumitelné
C1|g|Projekt byl ukončen pro ___ peněz.|nedostatek|nedostatku|nedostatkem
C1|p|Pustil to jedním ___ dovnitř a druhým ven.|uchem|okem|ústy
C1|w|Jeho výmluva nebyla moc ___: nikdo mu nevěřil.|věrohodná|důvěřivá|svědomitá
C1|c|Musíme ___ v úvahu všechny podrobnosti.|vzít|dát|položit
C1|g|I ___ pršelo, koncert se uskuteční.|kdyby|aby|že
`,
  pl: `
A1|w|Jestem głodny. Chcę coś ___.|zjeść|przeczytać|ubrać
A1|g|Ja ___ z Warszawy.|jestem|jesteś|jest
A1|p|— Dziękuję! — ___!|Proszę|Dzień dobry|Smacznego
A1|w|Brat mojej mamy to mój ___.|wujek|dziadek|kuzyn
A1|c|Rano ___ zęby.|myję|piorę|gotuję
A1|g|Ja mieszkam w Krakowie. A gdzie ___ ty?|mieszkasz|mieszkam|mieszka
A2|w|Pada deszcz. Weź ___.|parasol|lodówkę|poduszkę
A2|g|Wczoraj ___ do kina.|poszliśmy|idziemy|pójdziemy
A2|p|— Jutro mam egzamin. — ___!|Powodzenia|Smacznego|Wesołych Świąt
A2|w|Pociąg się spóźnia, musimy ___.|poczekać|wygrać|ugotować
A2|c|Czy mogę ___ pytanie?|zadać|zapytać|położyć
A2|g|Ona jest starsza ___ mnie.|ode|niż|za
B1|w|To za drogie, nie ___ mnie na to.|stać|płacić|wydać
B1|g|Gdybym miał czas, ___ z wami.|poszedłbym|pójdę|poszedłem
B1|p|— Nie będzie ci przeszkadzać, jeśli otworzę okno? — Nie, wszystko mi ___.|jedno|żal|trzeba
B1|w|Te buty są na mnie za małe. Chcę je ___.|wymienić|przeprowadzić|odwołać
B1|c|Dzisiaj musimy ___ decyzję.|podjąć|zrobić|wziąć
B1|g|Interesuję się ___.|muzyką|muzykę|muzyki
B2|w|Zebranie ___ na przyszły tydzień.|przełożono|przerwano|przekonano
B2|g|___ był zmęczony, poszedł do pracy.|Chociaż|Pomimo|Jednak
B2|p|Nie żartuję i nie nabijam cię w ___.|butelkę|szklankę|beczkę
B2|w|Nigdy nie przyzna, że nie ma racji. Jest bardzo ___.|uparty|hojny|rzetelny
B2|c|Nowa ustawa wejdzie w ___ w maju.|życie|siłę|moc
B2|g|Im więcej czytam, ___ więcej rozumiem.|tym|niż|jak
C1|w|Przepis jest tak ___, że każdy rozumie go inaczej.|niejasny|jednoznaczny|czytelny
C1|g|Projekt zamknięto wobec ___ pieniędzy.|braku|brak|brakiem
C1|p|Puścił moje słowa mimo ___.|uszu|oczu|rąk
C1|w|Jego wymówka nie była zbyt ___: nikt mu nie uwierzył.|wiarygodna|łatwowierna|sumienna
C1|c|Trzeba ___ pod uwagę wszystkie szczegóły.|wziąć|dać|położyć
C1|g|Niepotrzebnie mu to powiedziałeś: nie ___ tego robić.|trzeba było|udało się|dało się
`,
  kk: `
A1|w|Қарным ашты. ___ жегім келеді.|Нан|Кітап|Орындық
A1|g|Мен Алматыда ___.|тұрамын|тұрасың|тұрады
A1|p|— Рақмет! — ___!|Оқасы жоқ|Сәлеметсіз бе|Қайырлы түн
A1|w|Әкемнің әкесі — менің ___.|атам|әжем|інім
A1|c|Мен таңертең тісімді ___.|жуамын|ішемін|оқимын
A1|g|Менде екі кітап ___.|бар|емес|барады
A2|w|Жаңбыр жауып тұр. ___ ал.|Қолшатыр|Тоңазытқыш|Жастық
A2|g|Кеше біз киноға ___.|бардық|барамыз|барыңыз
A2|p|— Ертең емтиханым бар. — ___!|Сәттілік|Ас болсын|Туған күніңмен
A2|w|Пойыз кешігіп жатыр, ___ керек.|күту|жеңу|тігу
A2|c|Сұрақ ___ бола ма?|қоюға|салуға|жеуге
A2|g|Ол ___ үлкен.|менен|маған|мені
B1|w|Бұл тым қымбат, оны сатып алуға ___ жетпейді.|ақшам|уақытым|сөзім
B1|g|Менің Астанаға ___ келеді.|барғым|баруды|барып
B1|p|— Терезені ашсам, қарсы емессің бе? — Жоқ, маған ___.|бәрібір|өкінішті|керек
B1|w|Бұл аяқ киім маған тар. Оны ___ келеді.|ауыстырғым|ішкім|оқығым
B1|c|Бүгін біз шешім ___ керек.|қабылдауымыз|қоюымыз|салуымыз
B1|g|Кеше жаңбыр жауды, ___ біз үйде қалдық.|сондықтан|өйткені|себебі
B2|w|Жиналыс келесі аптаға ___.|шегерілді|бұзылды|жеңілді
B2|g|Егер сен айтқан ___, мен келер едім.|болсаң|болсам|болдың
B2|p|Оның көңілі ___ тұр, ешкіммен сөйлескісі келмейді.|түсіп|өсіп|толып
B2|w|Ол қателескенін ешқашан мойындамайды. Ол өте ___.|қыңыр|жомарт|мейірімді
B2|c|Жаңа заң мамыр айында күшіне ___.|енеді|шығады|түседі
B2|g|Шаршағанына ___, ол жұмысқа кетті.|қарамастан|қарсы|дейін
C1|w|Ереже өте ___ жазылған, әркім оны өзінше түсінеді.|бұлыңғыр|анық|айқын
C1|g|Сен ___, біз ешқайда бармаймыз.|келмейінше|келген сайын|келгелі
C1|p|Ол бәрін қас пен ___ арасында бітірді.|көздің|қолдың|сөздің
C1|w|Оның сылтауы ___ емес еді: оған ешкім сенбеді.|нанымды|сенгіш|аңғал
C1|c|Ақша жетіспегендіктен жоба ___ қалды.|аяқсыз|қолсыз|тілсіз
C1|g|Ол бәрін біле ___, үндемеді.|тұра|бере|ала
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
  const seen: Record<string, number> = {};
  return (ROWS[lang] ?? "")
    .trim()
    .split("\n")
    .filter((row) => row.startsWith(`${level}|`))
    .map((row) => {
      const [, kind = "", sentence = "", answer = "", first = "", second = ""] = row.split("|");
      const number = (seen[kind] ?? 0) + 1;
      seen[kind] = number;
      return { id: `${lang}-${level}-${kind}${number}`, level, sentence, answer, wrong: [first, second] };
    });
}

/** Null for a language without a test. Up to A2 a simple question, at B1 a story, above it an opinion. */
export function openPlacementQuestion(lang: string, level: PlacementLevel): string | null {
  const step = CEFR_LEVELS.indexOf(level);
  return OPEN_ROWS[lang]?.[step <= 1 ? 0 : step === 2 ? 1 : 2] ?? null;
}
