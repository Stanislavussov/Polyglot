import type { LockLang } from "@polyglot/core/lock-books";

/** Number words from 0 to 99, as they are said when counting. The clues need nothing above. */
type Numbers = (value: number) => string;

const list = (words: string): string[] => words.split(" ");

/** Up to nineteen each number is a word of its own, then tens and units are put together by the language's rule. */
function spoken(low: readonly string[], tens: readonly string[], join: (ten: string, unit: number) => string): Numbers {
  return (value) => {
    const ten = tens[Math.floor(value / 10) - 2];
    if (value < 20 || ten === undefined) return low[value] ?? String(value);
    return value % 10 === 0 ? ten : join(ten, value % 10);
  };
}

const spaced = (low: string, tens: string): Numbers => {
  const words = list(low);
  return spoken(words, list(tens), (ten, unit) => `${ten} ${words[unit]}`);
};

const EN = list(
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
);
const DE = list(
  "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn",
);
const FR = list(
  "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf",
);
const ES = list(
  "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve",
);
const ES_TWENTIES = list(
  "veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve",
);
const IT = list(
  "zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove",
);
const PT = list(
  "zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove",
);

const french = spoken(FR, list("vingt trente quarante cinquante soixante"), (ten, unit) =>
  unit === 1 ? `${ten} et un` : `${ten}-${FR[unit]}`,
);
const spanish = spoken(
  ES,
  list("veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa"),
  (ten, unit) => `${ten} y ${ES[unit]}`,
);

export const NUMBERS = {
  en: spoken(EN, list("twenty thirty forty fifty sixty seventy eighty ninety"), (ten, unit) => `${ten}-${EN[unit]}`),
  de: spoken(
    DE,
    list("zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig"),
    (ten, unit) => `${unit === 1 ? "ein" : DE[unit]}und${ten}`,
  ),
  // From seventy on French counts in twenties: sixty-eleven, four-twenty-ten.
  fr: (value) => {
    if (value < 70) return french(value);
    if (value === 71) return "soixante et onze";
    if (value < 80) return `soixante-${FR[value - 60]}`;
    return value === 80 ? "quatre-vingts" : `quatre-vingt-${FR[value - 80]}`;
  },
  es: (value) => (value >= 20 && value < 30 ? (ES_TWENTIES[value - 20] ?? "") : spanish(value)),
  it: spoken(IT, list("venti trenta quaranta cinquanta sessanta settanta ottanta novanta"), (ten, unit) => {
    // The ten loses its last vowel before another one, and a final "tre" takes the stress.
    if (unit === 1 || unit === 8) return `${ten.slice(0, -1)}${IT[unit]}`;
    return unit === 3 ? `${ten}tré` : `${ten}${IT[unit]}`;
  }),
  pt: spoken(
    PT,
    list("vinte trinta quarenta cinquenta sessenta setenta oitenta noventa"),
    (ten, unit) => `${ten} e ${PT[unit]}`,
  ),
  ru: spaced(
    "ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать",
    "двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто",
  ),
  uk: spaced(
    "нуль один два три чотири п’ять шість сім вісім дев’ять десять одинадцять дванадцять тринадцять чотирнадцять п’ятнадцять шістнадцять сімнадцять вісімнадцять дев’ятнадцять",
    "двадцять тридцять сорок п’ятдесят шістдесят сімдесят вісімдесят дев’яносто",
  ),
  pl: spaced(
    "zero jeden dwa trzy cztery pięć sześć siedem osiem dziewięć dziesięć jedenaście dwanaście trzynaście czternaście piętnaście szesnaście siedemnaście osiemnaście dziewiętnaście",
    "dwadzieścia trzydzieści czterdzieści pięćdziesiąt sześćdziesiąt siedemdziesiąt osiemdziesiąt dziewięćdziesiąt",
  ),
  cs: spaced(
    "nula jedna dva tři čtyři pět šest sedm osm devět deset jedenáct dvanáct třináct čtrnáct patnáct šestnáct sedmnáct osmnáct devatenáct",
    "dvacet třicet čtyřicet padesát šedesát sedmdesát osmdesát devadesát",
  ),
  kk: (value) => {
    const units = list("нөл бір екі үш төрт бес алты жеті сегіз тоғыз");
    const tens = list("он жиырма отыз қырық елу алпыс жетпіс сексен тоқсан");
    if (value < 10) return units[value] ?? "";
    const ten = tens[Math.floor(value / 10) - 1] ?? "";
    return value % 10 === 0 ? ten : `${ten} ${units[value % 10]}`;
  },
} satisfies Record<LockLang, Numbers>;
