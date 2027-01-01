import { detectEidDay, iqamahDigits, timeToSeconds, type EidType, type NextPrayer } from "./display-utils";
import { addDaysToKey, noonOf } from "./schedule-utils";
import { secondsOnClock } from "./taraweeh";

/** Length of an Eid prayer with its khutbah, in minutes, until a mosque saves its own. */
export const USUAL_EID_MINS = 30;

export interface EidSettings {
  time1?: string;
  time2?: string;
  time3?: string;
  imam1?: string;
  imam2?: string;
  imam3?: string;
  location1?: string;
  location2?: string;
  location3?: string;
  duration?: number;
  fitranaAmount?: string;
  qurbaniNote?: string;
  venueNote?: string;
}

export interface EidPrayer {
  /** "1st", "2nd" or "3rd". A single prayer has none. */
  order?: string;
  time: string;
  imam?: string;
  place?: string;
  state: "later" | "next" | "now" | "finished";
}

const text = (value?: string) => value?.trim() || undefined;

/**
 * The Eid prayers in the order they are prayed. Two at the same time, in two places, are one
 * prayer with one number. On another day than Eid there is no `now`, and they are all "later".
 */
export function eidPrayers(settings: EidSettings | undefined, now: Date | null): EidPrayer[] {
  const slots = [
    { time: settings?.time1, imam: settings?.imam1, place: settings?.location1 },
    { time: settings?.time2, imam: settings?.imam2, place: settings?.location2 },
    { time: settings?.time3, imam: settings?.imam3, place: settings?.location3 },
  ].flatMap(({ time, imam, place }) =>
    time && timeToSeconds(time) > 0
      ? [{ time: time.trim(), start: timeToSeconds(time), imam: text(imam), place: text(place) }]
      : []
  );
  slots.sort((a, b) => a.start - b.start);
  const starts = [...new Set(slots.map((s) => s.start))];
  const length = (Number(settings?.duration) || USUAL_EID_MINS) * 60;
  const sec = now ? secondsOnClock(now) : -1;
  const upcoming = starts.find((start) => start > sec);

  return slots.map(({ start, ...slot }) => {
    const turn = starts.indexOf(start);
    const end = Math.min(start + length, starts[turn + 1] ?? Infinity);
    return {
      order: starts.length > 1 ? ["1st", "2nd", "3rd"][turn] : undefined,
      ...slot,
      state: !now ? "later" : sec >= end ? "finished" : sec >= start ? "now" : start === upcoming ? "next" : "later",
    };
  });
}

/** What the mosque waits for: the next Eid prayer or the next daily one, whichever comes first. */
export function nextOnEid(
  prayers: EidPrayer[],
  daily: NextPrayer | null,
  now: Date
): { eid?: EidPrayer; daily?: NextPrayer; secondsUntil: number } | null {
  const eid = prayers.find((p) => p.state === "next");
  const wait = eid ? timeToSeconds(eid.time) - secondsOnClock(now) : Infinity;
  if (eid && wait <= (daily?.secondsUntil ?? Infinity)) return { eid, secondsUntil: wait };
  return daily && { daily, secondsUntil: daily.secondsUntil };
}

/**
 * Days until each Eid, 0 on the day itself. In many countries the moon is sighted a day or two
 * later than the calendar expects, so up to `late` days after its date can still count as the day.
 */
export function daysToEids(today: Date, hijriAdjustDays = 0, late = 0): Record<EidType, number> {
  const days: Record<EidType, number> = { fitr: Infinity, adha: Infinity };
  for (let ahead = -late; ahead <= 360; ahead++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + ahead, 12);
    const eid = detectEidDay(day, hijriAdjustDays);
    if (eid) days[eid] = Math.min(days[eid], Math.max(0, ahead));
  }
  return days;
}

/** The next Eid and its date as "YYYY-MM-DD", by the calendar and the mosque's own adjustment. */
export function nextEidDay(today: string, hijriAdjustDays = 0): { type: EidType; date: string } | null {
  const days = daysToEids(noonOf(today), hijriAdjustDays);
  const type = days.adha < days.fitr ? "adha" : "fitr";
  return Number.isFinite(days[type]) ? { type, date: addDaysToKey(today, days[type]) } : null;
}

/** For a preview at any hour: the morning of the Eid in so many days, 40 minutes before its first prayer. */
export function eidMorning(now: Date, prayers: EidPrayer[], days = 0): Date {
  const morning = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  morning.setSeconds(timeToSeconds(prayers[0]?.time) - 40 * 60 + now.getSeconds());
  return morning;
}

/**
 * Whether an Eid prayer is still to come. Without saved times nobody can say when, but it is prayed
 * in the morning. As in `eidPrayers`, there is no `now` on another day than Eid.
 */
export const eidToCome = (prayers: EidPrayer[], now: Date | null): boolean =>
  prayers.length ? prayers.some((p) => p.state === "next" || p.state === "later") : !now || now.getHours() < 12;

/** Fitrana or Qurbani, and the mosque's note about the place, for as long as they are of use. */
export function eidNotes(type: EidType, settings: EidSettings, prayers: EidPrayer[], now: Date | null): string[] {
  const toCome = eidToCome(prayers, now);
  const amount = text(settings.fitranaAmount);
  const fitrana = !amount
    ? "Give Fitrana for everyone at home before the Eid prayer"
    : /before/i.test(amount)
      ? `Fitrana ${amount}`
      : `Fitrana ${amount}, due before the Eid prayer`;
  const giving =
    type === "adha"
      ? (text(settings.qurbaniNote) ?? "Qurbani begins after the Eid prayer, until sunset on 13 Dhul Hijjah")
      : toCome && fitrana;
  const venue = (toCome || prayers.some((p) => p.state === "now")) && text(settings.venueNote);
  return [giving, venue].filter((note): note is string => Boolean(note));
}

/** Whether the takbir is still said: until the last prayer on Eid al-Fitr, all day on Eid al-Adha. */
export const takbirNow = (type: EidType, prayers: EidPrayer[], now: Date | null): boolean =>
  type === "adha" || eidToCome(prayers, now);

/** Which of several notes to show, when each one stands for its own number of seconds. */
export function turnOf(stays: number[], sec: number): number {
  let left = sec % (stays.reduce((sum, stay) => sum + stay, 0) || 1);
  const turn = stays.findIndex((stay) => (left -= stay) < 0);
  return Math.max(0, turn);
}

/** A countdown in parts: hours only when there are any, and in the last minute only the seconds. */
export function countdownParts(secondsLeft: number): { digits: string; unit: string }[] {
  const hours = Math.floor(secondsLeft / 3600);
  if (hours < 1) return iqamahDigits(secondsLeft);
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
  return [
    { digits: two(hours), unit: hours === 1 ? "hour" : "hours" },
    { digits: two((secondsLeft % 3600) / 60), unit: "min" },
    { digits: two(secondsLeft % 60), unit: "sec" },
  ];
}
