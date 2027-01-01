import {
  addMinutes,
  applyHijriAdjust,
  isRamadanDay,
  phaseConfig,
  prayerTimeline,
  timeToSeconds,
  type PhaseSettings,
  type PrayerPhaseInput,
  type TaraweehMoment,
} from "./display-utils";
import { addDaysToKey, noonOf, wallDateKey, wallTime } from "./schedule-utils";

/**
 * Tharaweeh on the nights of Ramadan. Everything follows from the clock and the saved settings,
 * so a screen that restarts, or has no internet, finds the right moment by itself.
 *
 * A night runs from noon to noon and belongs to the evening it begins with. Its times are in
 * seconds since the midnight before that evening, so they keep rising after midnight.
 */
const DAY = 86_400;
const NOON = DAY / 2;
const onNight = (clock: number) => clock + (clock < NOON ? DAY : 0);
export const secondsOnClock = (now: Date) => now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

export interface TaraweehSettings {
  enabled: boolean;
  /** At a set time, or some minutes after Isha ends. */
  start: "fixed" | "after-isha";
  /** The set time, "HH:MM", or empty. */
  time: string;
  minsAfterIsha: number;
  /** Length of Isha on these nights, or undefined for its usual length. */
  ishaMins?: number;
  /** Length of Tharaweeh, in minutes. */
  duration: number;
  countdown: boolean;
}

const atLeast = (min: number, value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= min ? value : undefined;

export function readTaraweeh(eid: PhaseSettings["eid"]): TaraweehSettings {
  const saved = eid?.taraweeh;
  const time = eid?.taraweehTime?.trim() ?? "";
  // Before there was a switch, a mosque saved only a time.
  const hasTime = timeToSeconds(time) >= 0;
  return {
    enabled: saved?.enabled ?? hasTime,
    start: saved?.start ?? (hasTime ? "fixed" : "after-isha"),
    time,
    minsAfterIsha: atLeast(0, saved?.minsAfterIsha) ?? 10,
    ishaMins: atLeast(1, saved?.ishaMins),
    duration: atLeast(1, saved?.duration) ?? 60,
    countdown: saved?.countdown !== false,
  };
}

/** A mosque's settings with the length that Isha has on these nights. */
function withIshaLength(settings: PhaseSettings): PhaseSettings {
  const { ishaMins } = readTaraweeh(settings.eid);
  return ishaMins ? { ...settings, durations: { ...settings.durations, isha: ishaMins } } : settings;
}

export interface TaraweehPlan {
  /** When it begins, "HH:MM". */
  time: string;
  /** When the screens leave Isha, when Tharaweeh begins, and when it is over. */
  ishaEnd: number;
  begin: number;
  end: number;
}

/** From Fajr until noon a set time cannot be meant: someone typed 08:30 for the evening. */
const inTheMorning = (set: number, prayers: PrayerPhaseInput[] = []) =>
  set < NOON && set >= timeToSeconds(prayers.find((p) => p.key === "fajr")?.adhan);

/** When Tharaweeh is prayed with the times of one day, or null when that is not known. */
export function taraweehPlan(prayers: PrayerPhaseInput[], settings: PhaseSettings): TaraweehPlan | null {
  const { start, time, minsAfterIsha, duration } = readTaraweeh(settings.eid);
  const isha = prayers.find((p) => p.key === "isha");
  const times =
    isha &&
    prayerTimeline(
      { ...isha, athanEnabled: settings.athan?.ishaEnabled !== false },
      phaseConfig(withIshaLength(settings))
    );
  if (!times) return null;
  const afterMidnight = onNight(times.adhan) - times.adhan;
  const ishaEnd = times.prayerEnd + afterMidnight;
  /** On the clock Isha ends a little earlier, because the screens add the reminder to silence phones. */
  const ishaOver = times.iqamah + afterMidnight + (times.prayerEnd - times.silenceEnd);

  let begin = ishaOver + minsAfterIsha * 60;
  if (start === "fixed") {
    const set = timeToSeconds(time);
    if (set < 0 || inTheMorning(set, prayers)) return null;
    begin = Math.max(onNight(set), ishaOver);
  }
  const minute = Math.ceil(begin / 60);
  begin = Math.max(minute * 60, ishaEnd);
  return { time: addMinutes("00:00", minute), ishaEnd, begin, end: begin + duration * 60 };
}

/**
 * Tharaweeh on the evening of a date, or null when there is none. The first is on the evening
 * before the first fast, and the last on the evening before the last one.
 */
export function taraweehOn(
  evening: string,
  prayers: PrayerPhaseInput[],
  settings?: PhaseSettings | null
): TaraweehPlan | null {
  if (!settings || !readTaraweeh(settings.eid).enabled) return null;
  const fast = noonOf(addDaysToKey(evening, 1));
  return isRamadanDay(fast, hijriAdjustOf(settings)) ? taraweehPlan(prayers, settings) : null;
}

const hijriAdjustOf = (settings?: PhaseSettings | null) => Number(settings?.regional?.hijriAdjust) || 0;

/** The Hijri date of a night is that of the day after its evening. */
const hijriNight = (evening: string, settings?: PhaseSettings | null) =>
  applyHijriAdjust(noonOf(addDaysToKey(evening, 1)), hijriAdjustOf(settings));

/** The evenings with Tharaweeh still to come in this Ramadan or, outside it, in the next one. */
export function taraweehEvenings(from: string, hijriAdjust = 0): string[] {
  const evenings: string[] = [];
  for (let i = 0; i < 400; i++) {
    const evening = addDaysToKey(from, i);
    if (isRamadanDay(noonOf(addDaysToKey(evening, 1)), hijriAdjust)) evenings.push(evening);
    else if (evenings.length) break;
  }
  return evenings;
}

/** Why a set time is not kept: there is none, it is in the morning, or Isha ends later on some evenings. */
export type SetTimeProblem =
  | { kind: "missing" }
  | { kind: "morning"; meant: string }
  /** `suits` is the first time that is late enough on every evening. */
  | { kind: "early"; evenings: string[]; suits: string };

/** An evening, as "YYYY-MM-DD", with the prayer times of that day. */
export interface TaraweehEvening {
  evening: string;
  prayers: PrayerPhaseInput[];
}

export function setTimeProblem(nights: TaraweehEvening[], settings: PhaseSettings): SetTimeProblem | null {
  const { enabled, start, time } = readTaraweeh(settings.eid);
  if (!enabled || start !== "fixed") return null;
  const set = timeToSeconds(time);
  if (set < 0) return { kind: "missing" };
  if (inTheMorning(set, nights[0]?.prayers)) return { kind: "morning", meant: addMinutes(time, 12 * 60) };

  const moved = nights.flatMap(({ evening, prayers }) => {
    const plan = taraweehPlan(prayers, settings);
    return plan && timeToSeconds(plan.time) !== set ? [{ evening, ...plan }] : [];
  });
  if (moved.length === 0) return null;
  const latest = moved.reduce((a, b) => (b.begin > a.begin ? b : a));
  return { kind: "early", evenings: moved.map((m) => m.evening), suits: latest.time };
}

/** Tonight's Tharaweeh time for the lists on the boards, "HH:MM", until it is over. */
export function taraweehTonight(
  now: Date,
  prayers: PrayerPhaseInput[],
  settings?: PhaseSettings | null
): string | undefined {
  const plan = taraweehOn(wallDateKey(now), prayers, settings);
  return plan && secondsOnClock(now) < plan.end ? plan.time : undefined;
}

/** The moment of this night's Tharaweeh, with the settings the other screens follow on it. */
export function taraweehNight(
  now: Date,
  prayers: PrayerPhaseInput[],
  settings?: PhaseSettings | null
): { settings: PhaseSettings; moment: TaraweehMoment | null } | null {
  const clock = secondsOnClock(now);
  const evening = addDaysToKey(wallDateKey(now), clock < NOON ? -1 : 0);
  const plan = taraweehOn(evening, prayers, settings);
  if (!settings || !plan) return null;

  const t = onNight(clock);
  const { ishaEnd, begin, end, time } = plan;
  const phase = t < begin ? "before" : "during";
  const shown = t < end && (phase === "during" || (t >= ishaEnd && readTaraweeh(settings.eid).countdown));
  const moment: TaraweehMoment = {
    phase,
    time,
    clock: wallTime(now),
    night: hijriNight(evening, settings),
    secondsLeft: (phase === "before" ? begin : end) - t,
    total: phase === "before" ? begin - ishaEnd : end - begin,
  };
  return { settings: withIshaLength(settings), moment: shown ? moment : null };
}

/** A moment for the previews in the settings: the mosque's own times, on the next night of Ramadan. */
export function taraweehSample(
  phase: TaraweehMoment["phase"],
  now: Date,
  prayers: PrayerPhaseInput[],
  settings?: PhaseSettings | null
): TaraweehMoment {
  const usual = timeToSeconds("20:30");
  const plan = (settings && taraweehPlan(prayers, settings)) || {
    time: "20:30",
    ishaEnd: usual,
    begin: usual,
    end: usual + 3600,
  };
  const today = wallDateKey(now);
  const [evening = today] = taraweehEvenings(today, hijriAdjustOf(settings));
  const wait = plan.begin - plan.ishaEnd;
  const total = phase === "during" ? plan.end - plan.begin : wait >= 60 ? wait : 900;
  // The countdown starts with part of the ring lit, and runs from there again and again.
  const run = Math.floor(total * 0.7);
  const secondsLeft = phase === "during" ? total / 2 : run - (secondsOnClock(now) % run);
  return {
    phase,
    time: plan.time,
    clock: addMinutes("00:00", Math.floor(((phase === "during" ? plan.end : plan.begin) - secondsLeft) / 60)),
    night: hijriNight(evening, settings),
    secondsLeft,
    total,
  };
}

/** A date in the Hijri calendar, such as "16 Ramadan 1448", in English and Arabic. */
export function hijriDate(day: Date): { en: string; ar: string } {
  const format = (locale: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(day);
  return {
    en: format("en-GB-u-ca-islamic-umalqura").replace(" AH", ""),
    ar: format("ar-u-ca-islamic-umalqura-nu-arab"),
  };
}

/**
 * How far the ring around the countdown is lit. It is open on both sides, where the digits pass,
 * so its light goes along an upper and a lower arc: from the top (arc 0), along the bottom (1) and
 * back up (2). `reach` is the place on that arc, from -1 at its beginning to 1 at its end.
 */
export function ringPlace(progress: number): { arc: number; reach: number } {
  const p = Math.min(1, Math.max(0, progress));
  const arc = p < 0.25 ? 0 : p < 0.75 ? 1 : 2;
  return { arc, reach: (p - arc / 2) * 4 };
}
