import type { Approval } from "./approval";
import { getZonedWallDate, isRamadanDay, type RawIqamahValue } from "./display-utils";

/** Everything here works on the mosque's own calendar date, written as "YYYY-MM-DD". */

export interface ScheduleDay {
  year: number;
  month: number;
  day: number;
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
  estimatedFromYear?: number;
}

export type IqamahPrayer = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";

export interface IqamahTime {
  mode: "fixed" | "delay";
  value: string | number;
}

export interface IqamahChange extends IqamahTime {
  from: string;
  prayer: IqamahPrayer;
}

/** An iqamah for chosen weekdays, numbered like `Date.getDay()`: 0 is Sunday. */
export interface WeekdayIqamah extends IqamahTime {
  prayer: IqamahPrayer;
  days: number[];
}

export interface FridayEntry {
  date: string;
  session: number;
  khateeb: string;
  topic?: string;
}

export const IQAMAH_PRAYERS = [
  { key: "fajr", label: "Fajr" },
  { key: "dhuhr", label: "Dhuhr" },
  { key: "asr", label: "Asr" },
  { key: "maghrib", label: "Maghrib" },
  { key: "isha", label: "Isha" },
] as const;

const pad = (n: number) => String(n).padStart(2, "0");

export function dayKey(d: { year: number; month: number; day: number }): string {
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

/** Key for a wall-clock date from `getZonedWallDate`. */
export function wallDateKey(d: Date): string {
  return dayKey({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() });
}

/** The time on the clock of such a date, "HH:MM". */
export function wallTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The date and time at a mosque, wherever this computer is, and the name of its time zone. */
export function mosqueNow(at: Date, timezone?: string): { date: string; time: string; zone: string } {
  const wall = getZonedWallDate(at, timezone);
  let zone = "";
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, timeZoneName: "shortGeneric" }).formatToParts(at);
    zone = parts.find((p) => p.type === "timeZoneName")?.value ?? "";
  } catch {
    // An unknown time zone has no name to show.
  }
  return { date: wallDateKey(wall), time: wallTime(wall), zone };
}

export function addDaysToKey(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isFridayKey(key: string): boolean {
  return new Date(`${key}T00:00:00Z`).getUTCDay() === 5;
}

/** The next `count` Fridays, starting with `from` itself when it is one. */
export function nextFridays(from: string, count: number): string[] {
  let key = from;
  while (!isFridayKey(key)) key = addDaysToKey(key, 1);
  return Array.from({ length: count }, (_, i) => addDaysToKey(key, i * 7));
}

export function formatDayKey(key: string, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${key}T00:00:00Z`));
}

type Section = Record<string, unknown> | null | undefined;

const isKey = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function readChanges(iqama: Section): IqamahChange[] {
  const list = Array.isArray(iqama?.changes) ? (iqama.changes as IqamahChange[]) : [];
  return list.filter((c) => c && isKey(c.from)).sort((a, b) => a.from.localeCompare(b.from));
}

export function readRota(jumua: Section): FridayEntry[] {
  const list = Array.isArray(jumua?.rota) ? (jumua.rota as FridayEntry[]) : [];
  return list
    .filter((r) => r && isKey(r.date) && Boolean(r.khateeb))
    .sort((a, b) => a.date.localeCompare(b.date) || a.session - b.session);
}

/** False for a time that is only half filled in, so the usual iqamah stays instead. */
export const isCompleteTime = (v: unknown): v is IqamahTime => {
  const { mode, value } = (v ?? {}) as Partial<IqamahTime>;
  if (mode === "fixed") return typeof value === "string" && /^\d{2}:\d{2}$/.test(value);
  return mode === "delay" && value !== "" && Number.isFinite(Number(value));
};

export function readWeekdays(iqama: Section): WeekdayIqamah[] {
  const list = Array.isArray(iqama?.weekdays) ? (iqama.weekdays as WeekdayIqamah[]) : [];
  return list.filter((w) => isCompleteTime(w) && Array.isArray(w.days));
}

/** The Ramadan iqamah times that are filled in, or none when they are switched off. */
export function readRamadan(iqama: Section): Partial<Record<IqamahPrayer, IqamahTime>> {
  const saved = iqama?.ramadan as Record<string, unknown> | null | undefined;
  if (saved?.enabled !== true) return {};
  return Object.fromEntries(
    IQAMAH_PRAYERS.filter((p) => isCompleteTime(saved[p.key])).map((p) => [p.key, saved[p.key]])
  );
}

/** The middle of a day, for asking the Hijri calendar about it. */
export const noonOf = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
};

/** First and last fast of the current Ramadan, or of the next one. */
export function nextRamadan(key: string, hijriAdjustDays = 0): { from: string; to: string } | null {
  const isFast = (k: string) => isRamadanDay(noonOf(k), hijriAdjustDays);
  let from = key;
  if (isFast(key)) {
    while (isFast(addDaysToKey(from, -1))) from = addDaysToKey(from, -1);
  } else {
    for (let i = 0; !isFast(from); i++) {
      if (i > 366) return null;
      from = addDaysToKey(from, 1);
    }
  }
  let to = from;
  while (isFast(addDaysToKey(to, 1))) to = addDaysToKey(to, 1);
  return { from, to };
}

/** The Ramadan time for a prayer on a date, if there is one. */
function ramadanTime(iqama: Section, prayer: IqamahPrayer, key: string, hijriAdjustDays: number) {
  const time = readRamadan(iqama)[prayer];
  // Tharaweeh starts the evening before the first fast and stops the evening before Eid.
  const fast = prayer === "isha" ? addDaysToKey(key, 1) : key;
  return time && isRamadanDay(noonOf(fast), hijriAdjustDays) ? time : null;
}

/** The normal rules on a date: every planned change that has started, but no weekday or Ramadan times. */
export function usualIqama<T extends Record<string, unknown>>(iqama: T | undefined, key: string): T {
  const next: Record<string, unknown> = { ...iqama };
  for (const c of readChanges(iqama)) {
    if (c.from <= key) next[c.prayer] = { mode: c.mode, value: c.value };
  }
  return next as T;
}

/** Minutes to round a prayer's iqamah up to, or 0. Maghrib stays exact unless it is asked for. */
function roundingFor(iqama: Section, prayer: IqamahPrayer): number {
  return prayer === "maghrib" && iqama?.roundMaghrib !== true ? 0 : Number(iqama?.roundTo) || 0;
}

/** An iqamah straight after the adhan is meant to be exact, so it is never rounded. */
function withRounding(rule: unknown, roundTo: number): unknown {
  const { mode = "delay", value } =
    typeof rule === "number" ? { value: rule } : ((rule ?? { mode: "none" }) as { mode?: string; value?: unknown });
  return mode === "delay" && Number(value) > 0 ? { mode, value, roundTo } : rule;
}

/** The iqamah rules in force on a date. Ramadan times win over weekday times, and both over the normal ones. */
export function effectiveIqama<T extends Record<string, unknown>>(
  iqama: T | undefined,
  key: string,
  hijriAdjustDays = 0
): T {
  const next: Record<string, unknown> = usualIqama(iqama, key);
  const weekday = noonOf(key).getDay();
  for (const w of readWeekdays(iqama)) {
    if (w.days.includes(weekday)) next[w.prayer] = { mode: w.mode, value: w.value };
  }
  for (const { key: prayer } of IQAMAH_PRAYERS) {
    const time = ramadanTime(iqama, prayer, key, hijriAdjustDays);
    if (time) next[prayer] = { mode: time.mode, value: time.value };
    const roundTo = roundingFor(iqama, prayer);
    if (roundTo > 0) next[prayer] = withRounding(next[prayer], roundTo);
  }
  return next as T;
}

/** One sentence per date for changes that start within the next `days` days. */
export function iqamahNotices(
  iqama: Section,
  key: string,
  formatTime: (hhmm: string) => string,
  hijriAdjustDays = 0,
  days = 7
): string[] {
  if (!iqama || iqama.enabled === false) return [];
  const last = addDaysToKey(key, days);
  const byDate = new Map<string, string[]>();
  for (const c of readChanges(iqama)) {
    if (c.from <= key || c.from > last) continue;
    const label = IQAMAH_PRAYERS.find((p) => p.key === c.prayer)?.label;
    if (!label || ramadanTime(iqama, c.prayer, c.from, hijriAdjustDays)) continue;
    const text =
      c.mode === "fixed"
        ? `${label} at ${formatTime(String(c.value))}`
        : Number(c.value) === 0
          ? `${label} straight after the adhan`
          : `${label} ${roundingFor(iqama, c.prayer) > 0 ? "about " : ""}${c.value} minutes after the adhan`;
    byDate.set(c.from, [...(byDate.get(c.from) ?? []), text]);
  }
  return [...byDate].map(([from, list]) => `New iqamah from ${formatDayKey(from)}: ${list.join(", ")}`);
}

/** Speakers for the coming Friday (today included), or null when none are listed. */
export function comingFriday(jumua: Section, key: string): { date: string; entries: FridayEntry[] } | null {
  const date = nextFridays(key, 1)[0];
  const entries = readRota(jumua).filter((r) => r.date === date);
  return entries.length > 0 ? { date, entries } : null;
}

export interface DatedWidget {
  generatedAt?: string;
  mosque: {
    timezone?: string;
    approval?: Approval;
    config?: { iqama?: Record<string, unknown>; regional?: { hijriAdjust?: number } } | null;
  };
  today: unknown;
  tomorrow?: unknown;
  days?: ScheduleDay[];
}

/** A widget with the times and iqamah rules of one date, plus the rule for the next Fajr. */
export type WidgetForDate<T> = T & { tomorrowFajrRule?: RawIqamahValue };

/**
 * Picks the day from the stored list, so a screen that has been offline since yesterday (or
 * last week) still shows the right times. `later` is a longer list, used for days after the
 * stored one ends.
 */
export function widgetForDate<T extends DatedWidget>(
  widget: T,
  key: string,
  later: ScheduleDay[] = []
): WidgetForDate<T> {
  const tomorrowKey = addDaysToKey(key, 1);
  const iqama = widget.mosque.config?.iqama;
  const hijriAdjust = Number(widget.mosque.config?.regional?.hijriAdjust) || 0;
  const next: WidgetForDate<T> = {
    ...widget,
    mosque: {
      ...widget.mosque,
      config: widget.mosque.config && {
        ...widget.mosque.config,
        ...(iqama && { iqama: effectiveIqama(iqama, key, hijriAdjust) }),
      },
    },
    tomorrowFajrRule: effectiveIqama(iqama, tomorrowKey, hijriAdjust).fajr as RawIqamahValue,
  };
  const days = widget.days;
  // A date before the list starts means this device's clock is behind; trust the server's day.
  if (days?.length && key >= dayKey(days[0])) {
    const find = (wanted: string) =>
      [...days, ...later].find((d) => dayKey(d) === wanted) ?? null;
    next.today = find(key);
    next.tomorrow = find(tomorrowKey);
  }
  return next;
}

interface DatedNotice {
  startsAt?: string | null;
  endsAt?: string | null;
  sortOrder?: number | null;
}

interface NoticeLists {
  announcements?: DatedNotice[];
  mobileAnnouncements?: DatedNotice[];
  /** Announcements that start in the coming weeks. */
  laterAnnouncements?: DatedNotice[];
  upcomingEvents?: { startsAt: string }[];
}

/**
 * Starts and ends announcements on time and drops past events. The server does this too, but a
 * screen without internet has to do it by itself.
 */
export function withCurrentNotices<T>(widget: T, nowMs: number): T {
  const lists = widget as T & NoticeLists;
  const running = (n: DatedNotice) =>
    (!n.startsAt || Date.parse(n.startsAt) <= nowMs) && (!n.endsAt || Date.parse(n.endsAt) >= nowMs);
  const next: T & NoticeLists = { ...lists };
  if (lists.announcements) {
    next.announcements = [...lists.announcements, ...(lists.laterAnnouncements ?? [])]
      .filter(running)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    // Moved, not copied: the Eid layout inside the main one sorts these lists a second time.
    next.laterAnnouncements = lists.laterAnnouncements?.filter((n) => !running(n));
  }
  if (lists.mobileAnnouncements) next.mobileAnnouncements = lists.mobileAnnouncements.filter(running);
  if (lists.upcomingEvents) {
    next.upcomingEvents = lists.upcomingEvents.filter((e) => Date.parse(e.startsAt) >= nowMs);
  }
  return next;
}

const CLOCK_TOLERANCE_MS = 10 * 60_000;

/**
 * What a screen says while it cannot reach the server, or null when it can. A device that lost
 * power may restart with an old date, and without internet nothing corrects its clock. When it is
 * earlier than the last update (`savedAt`), the times on screen cannot be trusted.
 */
export function offlineNote(offline: boolean, nowMs: number, savedAt: number): string | null {
  if (!offline) return null;
  if (nowMs > 0 && nowMs < savedAt - CLOCK_TOLERANCE_MS) return "Offline, device clock is wrong";
  return "Offline, showing saved times";
}

/** The more recently generated of two copies. */
export function newerWidget<T extends DatedWidget>(a: T | null, b: T | null): T | null {
  if (!a || !b) return a ?? b;
  return (b.generatedAt ?? "") > (a.generatedAt ?? "") ? b : a;
}
