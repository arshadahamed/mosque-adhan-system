/**
 * One example day for the homepage: where the sun stands at each minute, matching the example prayer
 * times. The slider runs from 3 in the morning to 3 the next night, so that Isha comes last.
 */
export const DAY_START = 180;
export const DAY_END = DAY_START + 1440;

const FAJR = 310;
const SUNRISE = 388;
const DHUHR = 735;
const ASR = 935;
const MAGHRIB = 1100;
const ISHA = 1180;
const HIGHEST = Math.sin((76 * Math.PI) / 180);

/** Minutes since midnight as a place on the slider: 1 AM belongs to the night before. */
export const inDay = (minute: number) => (minute < DAY_START ? minute + 1440 : minute);

export interface Sun {
  /** -1 at sunrise (left), 0 when it is highest, 1 at sunset (right). */
  across: number;
  /** The sine of its height above the horizon. Below 0 it has set. */
  up: number;
}

export function sunAt(minute: number): Sun {
  const day = MAGHRIB - SUNRISE;
  const night = 1440 - day;
  let angle: number;
  if (minute < SUNRISE) angle = ((minute - SUNRISE) / night) * Math.PI;
  else if (minute <= MAGHRIB) angle = ((minute - SUNRISE) / day) * Math.PI;
  else angle = Math.PI + ((minute - MAGHRIB) / night) * Math.PI;
  return { across: -Math.cos(angle), up: Math.sin(angle) * HIGHEST };
}

interface PartOfDay {
  key: "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha" | null;
  label: string;
  text: string;
}

const PARTS: Array<PartOfDay & { from: number }> = [
  { from: DAY_START, key: null, label: "Night", text: "Dark until first light." },
  { from: FAJR, key: "fajr", label: "Fajr", text: "First light in the east." },
  { from: SUNRISE, key: "sunrise", label: "Sunrise", text: "The sun is up." },
  { from: DHUHR, key: "dhuhr", label: "Dhuhr", text: "The sun is past its peak." },
  { from: ASR, key: "asr", label: "Asr", text: "Shadows grow long." },
  { from: MAGHRIB, key: "maghrib", label: "Maghrib", text: "The sun has set." },
  { from: ISHA, key: "isha", label: "Isha", text: "The last light is gone." },
];

export function partOfDay(minute: number): PartOfDay {
  return PARTS.findLast((part) => minute >= part.from) ?? PARTS[0];
}

/** Where the opening begins, so that the sun travels forward to the present time. */
export const introStart = (minute: number) => (minute >= FAJR + 60 ? FAJR : Math.max(DAY_START, minute - 60));
