import type { Clue } from "./clues";
import { type LockLang, NUMBERS } from "./numbers";

type Said<K extends Clue["kind"]> = Extract<Clue, { kind: K }>;
type Trio = readonly [string, string, string];

/** How one language says every kind of clue. Whole sentences: built from smaller parts they would break its grammar. */
type Phrasebook = { [K in Clue["kind"]]: (clue: Said<K>) => string };

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const { en, ru, uk, pl, cs, de, fr, es, it, pt, kk } = NUMBERS;

const EN: Trio = ["first", "second", "third"];
const RU: Trio = ["Первая", "Вторая", "Третья"];
const RU_THAN: Trio = ["первой", "второй", "третьей"];
const UK: Trio = ["Перша", "Друга", "Третя"];
const UK_THAN: Trio = ["першу", "другу", "третю"];
const PL: Trio = ["Pierwsza", "Druga", "Trzecia"];
const PL_THAN: Trio = ["pierwszej", "drugiej", "trzeciej"];
const CS: Trio = ["První", "Druhá", "Třetí"];
const DE: Trio = ["erste", "zweite", "dritte"];
const FR: Trio = ["premier", "deuxième", "troisième"];
const ES: Trio = ["primera", "segunda", "tercera"];
const IT: Trio = ["prima", "seconda", "terza"];
const PT: Trio = ["primeiro", "segundo", "terceiro"];
const KK: Trio = ["Бірінші", "Екінші", "Үшінші"];
const KK_THAN: Trio = ["біріншісінен", "екіншісінен", "үшіншісінен"];
// Endings follow the sound of each numeral, so they are listed.
const KK_FROM = [
  "нөлден",
  "бірден",
  "екіден",
  "үштен",
  "төрттен",
  "бестен",
  "алтыдан",
  "жетіден",
  "сегізден",
  "тоғыздан",
];
const KK_BY = ["нөлге", "бірге", "екіге", "үшке", "төртке", "беске", "алтыға", "жетіге", "сегізге", "тоғызға"];
const KK_NOR = [
  "нөл де",
  "бір де",
  "екі де",
  "үш те",
  "төрт те",
  "бес те",
  "алты да",
  "жеті де",
  "сегіз де",
  "тоғыз да",
];

const enA = (digit: number): string => `${digit === 8 ? "an" : "a"} ${en(digit)}`;
const deNoun = (digit: number): string => capital(de(digit));
const itA = (digit: number): string => (digit === 0 ? "uno zero" : digit === 1 ? "un uno" : `un ${it(digit)}`);
const esA = (digit: number): string => `un ${es(digit)}`;

const PHRASES: Record<LockLang, Phrasebook> = {
  en: {
    is: (c) => `The ${EN[c.place]} digit is ${en(c.digit)}.`,
    has: (c) => `There is ${enA(c.digit)} in the code.`,
    // Not "there is no one in the code": that says nobody is there.
    hasNot: (c) => `There isn’t ${enA(c.digit)} in the code.`,
    sum: (c) => `The digits add up to ${en(c.total)}.`,
    parity: (c) => `The ${EN[c.place]} digit is ${c.even ? "even" : "odd"}.`,
    pair: (c) => `The ${c.end} two digits make the number ${en(c.value)}.`,
    compare: (c) => `The ${EN[c.place]} digit is ${c.greater ? "greater" : "less"} than the ${EN[c.than]}.`,
    twice: (c) => `The ${EN[c.place]} digit is twice as big as the ${EN[c.than]}.`,
    more: (c) => `The ${EN[c.place]} digit is ${en(c.by)} more than the ${EN[c.than]}.`,
    same: (c) => `The ${EN[c.place]} and ${EN[c.than]} digits are the same.`,
    either: (c) => `The ${EN[c.place]} digit is either ${en(c.digits[0])} or ${en(c.digits[1])}.`,
    neither: (c) => `The ${EN[c.place]} digit is neither ${en(c.digits[0])} nor ${en(c.digits[1])}.`,
    range: (c) => `The ${EN[c.place]} digit is greater than ${en(c.above)} but less than ${en(c.below)}.`,
    largest: (c) => `The ${EN[c.place]} digit is the largest.`,
    onlyParity: (c) => `Only one digit is ${c.even ? "even" : "odd"}.`,
    different: () => "All the digits are different.",
  },
  ru: {
    is: (c) => `${RU[c.place]} цифра — ${ru(c.digit)}.`,
    has: (c) => `В коде есть цифра ${ru(c.digit)}.`,
    hasNot: (c) => `В коде нет цифры ${ru(c.digit)}.`,
    sum: (c) => `Сумма всех цифр — ${ru(c.total)}.`,
    parity: (c) => `${RU[c.place]} цифра ${c.even ? "чётная" : "нечётная"}.`,
    pair: (c) => `${c.end === "first" ? "Первые" : "Последние"} две цифры образуют число ${ru(c.value)}.`,
    compare: (c) => `${RU[c.place]} цифра ${c.greater ? "больше" : "меньше"} ${RU_THAN[c.than]}.`,
    twice: (c) => `${RU[c.place]} цифра вдвое больше ${RU_THAN[c.than]}.`,
    more: (c) => `${RU[c.place]} цифра на ${ru(c.by)} больше ${RU_THAN[c.than]}.`,
    same: (c) => `${RU[c.place]} и ${RU[c.than].toLowerCase()} цифры одинаковые.`,
    either: (c) => `${RU[c.place]} цифра — либо ${ru(c.digits[0])}, либо ${ru(c.digits[1])}.`,
    neither: (c) => `${RU[c.place]} цифра — не ${ru(c.digits[0])} и не ${ru(c.digits[1])}.`,
    range: (c) => `${RU[c.place]} цифра больше, чем ${ru(c.above)}, но меньше, чем ${ru(c.below)}.`,
    largest: (c) => `${RU[c.place]} цифра самая большая.`,
    onlyParity: (c) => `Только одна цифра ${c.even ? "чётная" : "нечётная"}.`,
    different: () => "Все цифры разные.",
  },
  uk: {
    is: (c) => `${UK[c.place]} цифра — ${uk(c.digit)}.`,
    has: (c) => `У коді є цифра ${uk(c.digit)}.`,
    hasNot: (c) => `У коді немає цифри ${uk(c.digit)}.`,
    sum: (c) => `Сума всіх цифр — ${uk(c.total)}.`,
    parity: (c) => `${UK[c.place]} цифра ${c.even ? "парна" : "непарна"}.`,
    pair: (c) => `${c.end === "first" ? "Перші" : "Останні"} дві цифри утворюють число ${uk(c.value)}.`,
    compare: (c) => `${UK[c.place]} цифра ${c.greater ? "більша" : "менша"} за ${UK_THAN[c.than]}.`,
    twice: (c) => `${UK[c.place]} цифра вдвічі більша за ${UK_THAN[c.than]}.`,
    more: (c) => `${UK[c.place]} цифра на ${uk(c.by)} більша за ${UK_THAN[c.than]}.`,
    same: (c) => `${UK[c.place]} і ${UK[c.than].toLowerCase()} цифри однакові.`,
    either: (c) => `${UK[c.place]} цифра — або ${uk(c.digits[0])}, або ${uk(c.digits[1])}.`,
    neither: (c) => `${UK[c.place]} цифра — не ${uk(c.digits[0])} і не ${uk(c.digits[1])}.`,
    range: (c) => `${UK[c.place]} цифра більша, ніж ${uk(c.above)}, але менша, ніж ${uk(c.below)}.`,
    largest: (c) => `${UK[c.place]} цифра найбільша.`,
    onlyParity: (c) => `Лише одна цифра ${c.even ? "парна" : "непарна"}.`,
    different: () => "Усі цифри різні.",
  },
  pl: {
    is: (c) => `${PL[c.place]} cyfra to ${pl(c.digit)}.`,
    has: (c) => `W kodzie jest cyfra ${pl(c.digit)}.`,
    hasNot: (c) => `W kodzie nie ma cyfry ${pl(c.digit)}.`,
    sum: (c) => `Suma wszystkich cyfr to ${pl(c.total)}.`,
    parity: (c) => `${PL[c.place]} cyfra jest ${c.even ? "parzysta" : "nieparzysta"}.`,
    pair: (c) => `${c.end === "first" ? "Pierwsze" : "Ostatnie"} dwie cyfry tworzą liczbę ${pl(c.value)}.`,
    compare: (c) => `${PL[c.place]} cyfra jest ${c.greater ? "większa" : "mniejsza"} od ${PL_THAN[c.than]}.`,
    twice: (c) => `${PL[c.place]} cyfra jest dwa razy większa od ${PL_THAN[c.than]}.`,
    more: (c) => `${PL[c.place]} cyfra jest o ${pl(c.by)} większa od ${PL_THAN[c.than]}.`,
    same: (c) => `${PL[c.place]} i ${PL[c.than].toLowerCase()} cyfra są takie same.`,
    either: (c) => `${PL[c.place]} cyfra to albo ${pl(c.digits[0])}, albo ${pl(c.digits[1])}.`,
    neither: (c) => `${PL[c.place]} cyfra to ani ${pl(c.digits[0])}, ani ${pl(c.digits[1])}.`,
    range: (c) => `${PL[c.place]} cyfra jest większa niż ${pl(c.above)}, ale mniejsza niż ${pl(c.below)}.`,
    largest: (c) => `${PL[c.place]} cyfra jest największa.`,
    onlyParity: (c) => `Tylko jedna cyfra jest ${c.even ? "parzysta" : "nieparzysta"}.`,
    different: () => "Wszystkie cyfry są różne.",
  },
  cs: {
    is: (c) => `${CS[c.place]} číslice je ${cs(c.digit)}.`,
    has: (c) => `V kódu je číslice ${cs(c.digit)}.`,
    hasNot: (c) => `V kódu není číslice ${cs(c.digit)}.`,
    sum: (c) => `Součet všech číslic je ${cs(c.total)}.`,
    parity: (c) => `${CS[c.place]} číslice je ${c.even ? "sudá" : "lichá"}.`,
    pair: (c) => `${c.end === "first" ? "První" : "Poslední"} dvě číslice tvoří číslo ${cs(c.value)}.`,
    compare: (c) => `${CS[c.place]} číslice je ${c.greater ? "větší" : "menší"} než ${CS[c.than].toLowerCase()}.`,
    twice: (c) => `${CS[c.place]} číslice je dvakrát větší než ${CS[c.than].toLowerCase()}.`,
    more: (c) => `${CS[c.place]} číslice je o ${cs(c.by)} větší než ${CS[c.than].toLowerCase()}.`,
    same: (c) => `${CS[c.place]} a ${CS[c.than].toLowerCase()} číslice jsou stejné.`,
    either: (c) => `${CS[c.place]} číslice je buď ${cs(c.digits[0])}, nebo ${cs(c.digits[1])}.`,
    neither: (c) => `${CS[c.place]} číslice není ani ${cs(c.digits[0])}, ani ${cs(c.digits[1])}.`,
    range: (c) => `${CS[c.place]} číslice je větší než ${cs(c.above)}, ale menší než ${cs(c.below)}.`,
    largest: (c) => `${CS[c.place]} číslice je největší.`,
    onlyParity: (c) => `Jen jedna číslice je ${c.even ? "sudá" : "lichá"}.`,
    different: () => "Všechny číslice jsou různé.",
  },
  de: {
    is: (c) => `Die ${DE[c.place]} Ziffer ist eine ${deNoun(c.digit)}.`,
    has: (c) => `Im Code gibt es eine ${deNoun(c.digit)}.`,
    hasNot: (c) => `Im Code gibt es keine ${deNoun(c.digit)}.`,
    sum: (c) => `Die Summe aller Ziffern ist ${de(c.total)}.`,
    parity: (c) => `Die ${DE[c.place]} Ziffer ist ${c.even ? "gerade" : "ungerade"}.`,
    pair: (c) => `Die ${c.end === "first" ? "ersten" : "letzten"} zwei Ziffern bilden die Zahl ${de(c.value)}.`,
    compare: (c) => `Die ${DE[c.place]} Ziffer ist ${c.greater ? "größer" : "kleiner"} als die ${DE[c.than]}.`,
    twice: (c) => `Die ${DE[c.place]} Ziffer ist doppelt so groß wie die ${DE[c.than]}.`,
    more: (c) => `Die ${DE[c.place]} Ziffer ist um ${de(c.by)} größer als die ${DE[c.than]}.`,
    same: (c) => `Die ${DE[c.place]} und die ${DE[c.than]} Ziffer sind gleich.`,
    either: (c) =>
      `Die ${DE[c.place]} Ziffer ist entweder eine ${deNoun(c.digits[0])} oder eine ${deNoun(c.digits[1])}.`,
    neither: (c) => `Die ${DE[c.place]} Ziffer ist weder eine ${deNoun(c.digits[0])} noch eine ${deNoun(c.digits[1])}.`,
    range: (c) => `Die ${DE[c.place]} Ziffer ist größer als ${de(c.above)}, aber kleiner als ${de(c.below)}.`,
    largest: (c) => `Die ${DE[c.place]} Ziffer ist die größte.`,
    onlyParity: (c) => `Nur eine Ziffer ist ${c.even ? "gerade" : "ungerade"}.`,
    different: () => "Alle Ziffern sind verschieden.",
  },
  fr: {
    is: (c) => `Le ${FR[c.place]} chiffre est un ${fr(c.digit)}.`,
    has: (c) => `Il y a un ${fr(c.digit)} dans le code.`,
    hasNot: (c) => `Il n’y a pas de ${fr(c.digit)} dans le code.`,
    sum: (c) => `La somme des chiffres est ${fr(c.total)}.`,
    parity: (c) => `Le ${FR[c.place]} chiffre est ${c.even ? "pair" : "impair"}.`,
    pair: (c) => `Les deux ${c.end === "first" ? "premiers" : "derniers"} chiffres forment le nombre ${fr(c.value)}.`,
    compare: (c) => `Le ${FR[c.place]} chiffre est plus ${c.greater ? "grand" : "petit"} que le ${FR[c.than]}.`,
    twice: (c) => `Le ${FR[c.place]} chiffre est le double du ${FR[c.than]}.`,
    more: (c) => `Le ${FR[c.place]} chiffre vaut ${fr(c.by)} de plus que le ${FR[c.than]}.`,
    same: (c) => `Le ${FR[c.place]} et le ${FR[c.than]} chiffre sont identiques.`,
    either: (c) => `Le ${FR[c.place]} chiffre est soit un ${fr(c.digits[0])}, soit un ${fr(c.digits[1])}.`,
    neither: (c) => `Le ${FR[c.place]} chiffre n’est ni un ${fr(c.digits[0])} ni un ${fr(c.digits[1])}.`,
    range: (c) => `Le ${FR[c.place]} chiffre est plus grand que ${fr(c.above)}, mais plus petit que ${fr(c.below)}.`,
    largest: (c) => `Le ${FR[c.place]} chiffre est le plus grand.`,
    onlyParity: (c) => `Un seul chiffre est ${c.even ? "pair" : "impair"}.`,
    different: () => "Tous les chiffres sont différents.",
  },
  es: {
    is: (c) => `La ${ES[c.place]} cifra es ${esA(c.digit)}.`,
    has: (c) => `En el código hay ${esA(c.digit)}.`,
    hasNot: (c) => `En el código no hay ningún ${es(c.digit)}.`,
    sum: (c) => `La suma de las cifras es ${es(c.total)}.`,
    parity: (c) => `La ${ES[c.place]} cifra es ${c.even ? "par" : "impar"}.`,
    pair: (c) => `Las dos ${c.end === "first" ? "primeras" : "últimas"} cifras forman el número ${es(c.value)}.`,
    compare: (c) => `La ${ES[c.place]} cifra es ${c.greater ? "mayor" : "menor"} que la ${ES[c.than]}.`,
    twice: (c) => `La ${ES[c.place]} cifra es el doble de la ${ES[c.than]}.`,
    more: (c) => `La ${ES[c.place]} cifra es ${es(c.by)} unidades mayor que la ${ES[c.than]}.`,
    same: (c) => `La ${ES[c.place]} y la ${ES[c.than]} cifra son iguales.`,
    either: (c) => `La ${ES[c.place]} cifra es o ${esA(c.digits[0])} o ${esA(c.digits[1])}.`,
    neither: (c) => `La ${ES[c.place]} cifra no es ni ${esA(c.digits[0])} ni ${esA(c.digits[1])}.`,
    range: (c) => `La ${ES[c.place]} cifra es mayor que ${es(c.above)}, pero menor que ${es(c.below)}.`,
    largest: (c) => `La ${ES[c.place]} cifra es la mayor.`,
    onlyParity: (c) => `Solo una cifra es ${c.even ? "par" : "impar"}.`,
    different: () => "Todas las cifras son diferentes.",
  },
  it: {
    is: (c) => `La ${IT[c.place]} cifra è ${itA(c.digit)}.`,
    has: (c) => `Nel codice c’è ${itA(c.digit)}.`,
    hasNot: (c) => `Nel codice non c’è ${c.digit === 0 ? "nessuno" : "nessun"} ${it(c.digit)}.`,
    sum: (c) => `La somma delle cifre è ${it(c.total)}.`,
    parity: (c) => `La ${IT[c.place]} cifra è ${c.even ? "pari" : "dispari"}.`,
    pair: (c) => `Le ${c.end === "first" ? "prime" : "ultime"} due cifre formano il numero ${it(c.value)}.`,
    compare: (c) => `La ${IT[c.place]} cifra è ${c.greater ? "maggiore" : "minore"} della ${IT[c.than]}.`,
    twice: (c) => `La ${IT[c.place]} cifra è il doppio della ${IT[c.than]}.`,
    more: (c) => `La ${IT[c.place]} cifra supera la ${IT[c.than]} di ${it(c.by)}.`,
    same: (c) => `La ${IT[c.place]} e la ${IT[c.than]} cifra sono uguali.`,
    either: (c) => `La ${IT[c.place]} cifra è o ${itA(c.digits[0])} o ${itA(c.digits[1])}.`,
    neither: (c) => `La ${IT[c.place]} cifra non è né ${itA(c.digits[0])} né ${itA(c.digits[1])}.`,
    range: (c) => `La ${IT[c.place]} cifra è maggiore di ${it(c.above)}, ma minore di ${it(c.below)}.`,
    largest: (c) => `La ${IT[c.place]} cifra è la più grande.`,
    onlyParity: (c) => `Una sola cifra è ${c.even ? "pari" : "dispari"}.`,
    different: () => "Tutte le cifre sono diverse.",
  },
  pt: {
    is: (c) => `O ${PT[c.place]} dígito é ${pt(c.digit)}.`,
    has: (c) => `Há um ${pt(c.digit)} no código.`,
    hasNot: (c) => `Não há nenhum ${pt(c.digit)} no código.`,
    sum: (c) => `A soma dos dígitos é ${pt(c.total)}.`,
    parity: (c) => `O ${PT[c.place]} dígito é ${c.even ? "par" : "ímpar"}.`,
    pair: (c) => `Os dois ${c.end === "first" ? "primeiros" : "últimos"} dígitos formam o número ${pt(c.value)}.`,
    compare: (c) => `O ${PT[c.place]} dígito é ${c.greater ? "maior" : "menor"} que o ${PT[c.than]}.`,
    twice: (c) => `O ${PT[c.place]} dígito é o dobro do ${PT[c.than]}.`,
    // "Unidades" is feminine, and two is the one numeral here that agrees with it.
    more: (c) => `O ${PT[c.place]} dígito é ${c.by === 2 ? "duas" : pt(c.by)} unidades maior que o ${PT[c.than]}.`,
    same: (c) => `O ${PT[c.place]} e o ${PT[c.than]} dígito são iguais.`,
    either: (c) => `O ${PT[c.place]} dígito é ou ${pt(c.digits[0])} ou ${pt(c.digits[1])}.`,
    neither: (c) => `O ${PT[c.place]} dígito não é nem ${pt(c.digits[0])} nem ${pt(c.digits[1])}.`,
    range: (c) => `O ${PT[c.place]} dígito é maior que ${pt(c.above)}, mas menor que ${pt(c.below)}.`,
    largest: (c) => `O ${PT[c.place]} dígito é o maior.`,
    onlyParity: (c) => `Só um dígito é ${c.even ? "par" : "ímpar"}.`,
    different: () => "Todos os dígitos são diferentes.",
  },
  kk: {
    is: (c) => `${KK[c.place]} цифр — ${kk(c.digit)}.`,
    has: (c) => `Кодта ${kk(c.digit)} цифры бар.`,
    hasNot: (c) => `Кодта ${kk(c.digit)} цифры жоқ.`,
    sum: (c) => `Барлық цифрдың қосындысы — ${kk(c.total)}.`,
    parity: (c) => `${KK[c.place]} цифр — ${c.even ? "жұп" : "тақ"}.`,
    pair: (c) => `${c.end === "first" ? "Алғашқы" : "Соңғы"} екі цифр ${kk(c.value)} санын құрайды.`,
    compare: (c) => `${KK[c.place]} цифр ${KK_THAN[c.than]} ${c.greater ? "үлкен" : "кіші"}.`,
    twice: (c) => `${KK[c.place]} цифр ${KK_THAN[c.than]} екі есе үлкен.`,
    more: (c) => `${KK[c.place]} цифр ${KK_THAN[c.than]} ${KK_BY[c.by]} артық.`,
    same: (c) => `${KK[c.place]} және ${KK[c.than].toLowerCase()} цифр бірдей.`,
    either: (c) => `${KK[c.place]} цифр — не ${kk(c.digits[0])}, не ${kk(c.digits[1])}.`,
    neither: (c) => `${KK[c.place]} цифр ${KK_NOR[c.digits[0]]}, ${KK_NOR[c.digits[1]]} емес.`,
    range: (c) => `${KK[c.place]} цифр ${KK_FROM[c.above]} үлкен, бірақ ${KK_FROM[c.below]} кіші.`,
    largest: (c) => `${KK[c.place]} цифр — ең үлкені.`,
    onlyParity: (c) => `Тек бір цифр ғана ${c.even ? "жұп" : "тақ"}.`,
    different: () => "Барлық цифр әртүрлі.",
  },
};

export const LOCK_LANGS = Object.keys(PHRASES) as readonly LockLang[];
export const isLockLang = (code: string): code is LockLang => (LOCK_LANGS as readonly string[]).includes(code);

export function say(clue: Clue, lang: LockLang): string {
  // The table is keyed by the clue's own kind; TypeScript cannot follow that link through an index.
  const phrase = PHRASES[lang][clue.kind] as (clue: Clue) => string;
  return phrase(clue);
}

/** The code read digit by digit: "four, seven, four". */
export const sayCode = (code: readonly number[], lang: LockLang): string =>
  code.map((digit) => NUMBERS[lang](digit)).join(", ");
