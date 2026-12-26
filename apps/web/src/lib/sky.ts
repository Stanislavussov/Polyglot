import { onMounted, onUnmounted, ref } from "vue";

export type Light = "dawn" | "day" | "dusk" | "night";
export type Season = "winter" | "spring" | "summer" | "autumn";

/** The hours at which dawn, day, dusk and night begin. */
type Hours = readonly [dawn: number, day: number, dusk: number, night: number];

const ALL_YEAR: Hours = [5, 9, 18, 22];

/** Roughly those of Europe: a moon in the picture at seven of a December evening, the sun at the same hour of June. */
const HOURS: Record<Season, Hours> = {
  winter: [7, 9, 16, 18],
  spring: [6, 8, 18, 21],
  summer: [5, 7, 19, 22],
  autumn: [6, 8, 17, 20],
};

const MONTHS: readonly Season[] = [
  "winter",
  "winter",
  "spring",
  "spring",
  "spring",
  "summer",
  "summer",
  "summer",
  "autumn",
  "autumn",
  "autumn",
  "winter",
];

/** Where the year is turned round. A browser tells the time zone, never the latitude; a zone not named here counts as northern. */
const SOUTHERN =
  /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Easter)$|^Africa\/(Johannesburg|Maputo|Harare|Windhoek|Gaborone|Maseru|Mbabane)$|^Indian\/(Mauritius|Reunion|Antananarivo)$|^America\/(Argentina\/.+|Buenos_Aires|Sao_Paulo|Bahia|Campo_Grande|Cuiaba|Araguaina|Montevideo|Asuncion|Santiago|Punta_Arenas|La_Paz)$|^Atlantic\/Stanley$/;

const zoneHere = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function lightAt(hour: number, [dawn, day, dusk, night]: Hours = ALL_YEAR): Light {
  if (hour < dawn || hour >= night) return "night";
  if (hour < day) return "dawn";
  return hour < dusk ? "day" : "dusk";
}

export function seasonAt(now: Date, zone = zoneHere()): Season {
  return MONTHS[(now.getMonth() + (SOUTHERN.test(zone) ? 6 : 0)) % 12];
}

/** The sky over the learner, by the clock and the calendar of their device. */
export function skyAt(now: Date, zone = zoneHere()): { light: Light; season: Season } {
  const season = seasonAt(now, zone);
  return { season, light: lightAt(now.getHours(), HOURS[season]) };
}

/** The top of a hill, with how steeply it falls to the left and to the right. */
export type Top = readonly [x: number, y: number, left: number, right: number];

const SNOW: Record<Season, number> = { winter: 14, spring: 7, summer: 0, autumn: 0 };

/** Deep in winter, what is left of it in spring. */
export function snowOn(tops: readonly Top[], season: Season): string {
  const deep = SNOW[season];
  if (deep === 0) return "";
  return tops
    .map(([x, y, left, right]) => {
      const [from, to] = [x - deep / left, x + deep / right];
      return `M${x} ${y}L${from} ${y + deep}L${(from + x) / 2} ${y + deep * 0.8}L${x} ${y + deep * 1.15}L${(x + to) / 2} ${y + deep * 0.8}L${to} ${y + deep}z`;
    })
    .join("");
}

/** Looked at again on coming back to the page: it can stay open from morning to night. */
export function useSky() {
  const sky = ref(skyAt(new Date()));
  const look = (): void => {
    if (!document.hidden) sky.value = skyAt(new Date());
  };
  onMounted(() => document.addEventListener("visibilitychange", look));
  onUnmounted(() => document.removeEventListener("visibilitychange", look));
  return sky;
}
