export interface PrayerClampRule {
  min?: string; // HH:MM floor (prayer will never be earlier than this)
  max?: string; // HH:MM ceiling (prayer will never be later than this)
}

export interface PrayerFixingRules {
  /** Clamp / floor-ceiling rules per daily prayer */
  clamps?: Partial<Record<"fajr" | "dhuhr" | "asr" | "maghrib" | "isha", PrayerClampRule>>;
  /** Relative offset rules (SRS FR-3.6) */
  fajrBeforeShuruqMins?: number | null;
  dhuhrBeforeAsrMins?: number | null;
  ishaAfterMaghribMins?: number | null;
}

export interface DayTimesShape {
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function fromMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(total)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function clampTime(current: string, rule?: PrayerClampRule): string {
  if (!rule || !HHMM_RE.test(current)) return current;
  let mins = toMinutes(current);
  if (rule.min && HHMM_RE.test(rule.min)) {
    mins = Math.max(mins, toMinutes(rule.min));
  }
  if (rule.max && HHMM_RE.test(rule.max)) {
    mins = Math.min(mins, toMinutes(rule.max));
  }
  return fromMinutes(mins);
}

/**
 * Applies high-latitude / seasonal floor-ceiling clamps and relative anchor offsets
 * (Fajr X min before Shuruq, Dhuhr X min before Asr, Isha X min after Maghrib)
 * to a single prayer day (SRS FR-3.6).
 */
export function applyFixingRulesToDay<T extends DayTimesShape>(
  day: T,
  rules: PrayerFixingRules
): T {
  const out: T = { ...day };

  // 1. Apply relative anchor rules first
  if (
    typeof rules.fajrBeforeShuruqMins === "number" &&
    rules.fajrBeforeShuruqMins > 0 &&
    HHMM_RE.test(out.shuruq)
  ) {
    out.fajr = fromMinutes(toMinutes(out.shuruq) - rules.fajrBeforeShuruqMins);
  }
  if (
    typeof rules.dhuhrBeforeAsrMins === "number" &&
    rules.dhuhrBeforeAsrMins > 0 &&
    HHMM_RE.test(out.asr)
  ) {
    out.dhuhr = fromMinutes(toMinutes(out.asr) - rules.dhuhrBeforeAsrMins);
  }
  if (
    typeof rules.ishaAfterMaghribMins === "number" &&
    rules.ishaAfterMaghribMins > 0 &&
    HHMM_RE.test(out.maghrib)
  ) {
    out.isha = fromMinutes(toMinutes(out.maghrib) + rules.ishaAfterMaghribMins);
  }

  // 2. Apply floor/ceiling clamps
  if (rules.clamps) {
    out.fajr = clampTime(out.fajr, rules.clamps.fajr);
    out.dhuhr = clampTime(out.dhuhr, rules.clamps.dhuhr);
    out.asr = clampTime(out.asr, rules.clamps.asr);
    out.maghrib = clampTime(out.maghrib, rules.clamps.maghrib);
    out.isha = clampTime(out.isha, rules.clamps.isha);
  }

  return out;
}
