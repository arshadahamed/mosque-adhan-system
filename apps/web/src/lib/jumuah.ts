import {
  applyAdhanOffset,
  mosquePhase,
  timeToSeconds,
  type JumuahMoment,
  type KioskPhaseResult,
  type PhaseSettings,
  type PrayerPhaseInput,
} from "./display-utils";
import {
  dayKey,
  nextFridays,
  readRota,
  wallDateKey,
  wallTime,
  type FridayEntry,
  type ScheduleDay,
} from "./schedule-utils";
import { taraweehNight } from "./taraweeh";

type Jumua = Record<string, unknown> | null | undefined;

/** Length of the khutbah and prayer, in minutes, until a mosque saves its own. */
export const USUAL_JUMUAH_MINS = 35;
const REMINDER_SECS = 20 * 60;

/** Jumu'ah times in the order they were entered. Without any, Jumu'ah is at Dhuhr. */
export function jumuahTimes(jumua: Jumua, dhuhr?: string): string[] {
  if (jumua?.enabled === false) return [];
  const listed = Array.isArray(jumua?.times) ? jumua.times : [];
  const times = [...listed, jumua?.time1, jumua?.time2, jumua?.time3].filter(
    (t): t is string => typeof t === "string" && /^\d{2}:\d{2}$/.test(t)
  );
  return times.length === 0 && dhuhr ? [dhuhr] : [...new Set(times)];
}

/** Dhuhr on the coming Friday, or today when it is one. */
export function fridayDhuhr(
  days: ScheduleDay[] | undefined,
  today: string | null,
  offsetMins?: number
): string | undefined {
  const friday = today && nextFridays(today, 1)[0];
  const dhuhr = days?.find((d) => dayKey(d) === friday)?.dhuhr;
  return dhuhr && applyAdhanOffset(dhuhr, offsetMins);
}

/**
 * The Jumu'ah screen for this moment of a Friday, with the khateeb listed for that Jumu'ah.
 * A switch that was never saved counts as on, which is how the settings page shows it.
 */
export function jumuahMoment(now: Date, jumua: Jumua, dhuhr?: string): JumuahMoment | null {
  if (now.getDay() !== 5) return null;
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const length = (Number(jumua?.duration) || USUAL_JUMUAH_MINS) * 60;
  const clock = wallTime(now);
  const today = wallDateKey(now);
  const speakers = readRota(jumua).filter((r) => r.date === today);
  const sessions = jumuahTimes(jumua, dhuhr)
    .map((time, i) => ({ time, start: timeToSeconds(time), speaker: speakers.find((s) => s.session === i + 1) }))
    .sort((a, b) => a.start - b.start);

  const during =
    jumua?.blockScreen !== false &&
    sessions.filter((s) => nowSec >= s.start && nowSec < s.start + length).at(-1);
  if (during) return { phase: "during", time: during.time, clock, speaker: during.speaker };

  const next =
    jumua?.reminder !== false && sessions.find((s) => nowSec < s.start && nowSec >= s.start - REMINDER_SECS);
  return next ? { phase: "before", time: next.time, clock, speaker: next.speaker } : null;
}

/**
 * What a screen shows now. On a Friday the adhan still comes first, then Jumu'ah takes the
 * place of the Dhuhr screens. On the nights of Ramadan, Tharaweeh fills the time after Isha.
 * Every layout uses this, so they change together.
 */
export function screenPhase<T extends PrayerPhaseInput>(
  now: Date,
  prayers: T[],
  settings?: PhaseSettings | null
): KioskPhaseResult<T> {
  const night = taraweehNight(now, prayers, settings);
  const phase = mosquePhase(now, prayers, night?.settings ?? settings);
  if (phase.mode === "ADHAN_CALLING") return phase;
  const jumuah = jumuahMoment(now, settings?.jumua, prayers.find((p) => p.key === "dhuhr")?.adhan);
  if (jumuah) return { mode: "JUMUAH", jumuah };
  // The countdown starts as soon as Isha ends, so it takes the place of the dhikr after Isha.
  const free = phase.mode === "NORMAL" || (phase.mode === "POST_PRAYER_DHIKR" && phase.prayer?.key === "isha");
  return free && night?.moment ? { mode: "TARAWEEH", taraweeh: night.moment } : phase;
}

// ── Speakers in the settings ──────────────────────────────────────────────────

export interface SpeakerText {
  khateeb: string;
  topic: string;
}

/** What was typed but not saved yet, by Friday and Jumu'ah: "2027-01-01:1". */
export type SpeakerEdits = Record<string, SpeakerText>;

export const speakerSlot = (date: string, session: number) => `${date}:${session}`;

export function speakerText(rota: FridayEntry[], edits: SpeakerEdits, date: string, session: number): SpeakerText {
  const saved = rota.find((r) => r.date === date && r.session === session);
  return edits[speakerSlot(date, session)] ?? { khateeb: saved?.khateeb ?? "", topic: saved?.topic ?? "" };
}

/** The saved list with the typed speakers in it. Emptying a name removes that speaker. */
export function withSpeakerEdits(rota: FridayEntry[], edits: SpeakerEdits): FridayEntry[] {
  const typed = Object.entries(edits).flatMap(([slot, text]): FridayEntry[] => {
    if (!text.khateeb.trim()) return [];
    const [date, session] = slot.split(":");
    return [{ date, session: Number(session), khateeb: text.khateeb.trim(), topic: text.topic.trim() || undefined }];
  });
  return [...rota.filter((r) => !(speakerSlot(r.date, r.session) in edits)), ...typed];
}

/** The slot of a topic that cannot be saved yet, because its khateeb is missing. */
export const topicWithoutKhateeb = (edits: SpeakerEdits): string | undefined =>
  Object.keys(edits).find((slot) => edits[slot].topic.trim() !== "" && edits[slot].khateeb.trim() === "");

// ── Large text for the screens ────────────────────────────────────────────────

export interface TextBox {
  width: number;
  height: number;
  /** Largest size to use, however short the text is. */
  max: number;
  lineHeight: number;
  /** The share of its size that a text may lose to stand on fewer lines. A quarter if not given. */
  giveUp?: number;
}

const SPACE = 0.28;

/** Width of a letter in the display fonts, in ems. A little generous, so a line never breaks early. */
function letterWidth(letter: string): number {
  if (/\p{Mn}/u.test(letter)) return 0; // vowel marks sit above or below another letter
  if (letter === "\ufdfd") return 12.3; // the whole bismillah in one sign
  if (/[\ufdf0-\ufdfc]/.test(letter)) return 1.25; // one-sign honorifics
  if (/[mwMW]/.test(letter)) return 0.9;
  if (/\p{Script=Arabic}/u.test(letter)) return 0.48;
  if (/\p{Lu}/u.test(letter)) return 0.7;
  if (/[\p{Script=Latin}\p{N}]/u.test(letter)) return 0.56;
  if (/\p{P}/u.test(letter)) return 0.4;
  return 1.05; // Tamil, Sinhala and other wide scripts
}

/**
 * The largest size at which a text fits its box. Fewer lines win when they are nearly as large.
 * A line break in the text starts a new line.
 */
export function fitSize(text: string, { width, height, max, lineHeight, giveUp = 0.25 }: TextBox): number {
  const paragraphs = text
    .trim()
    .split("\n")
    .map((part) =>
      part
        .trim()
        .split(/\s+/)
        .map((word) => [...word].reduce((sum, letter) => sum + letterWidth(letter), 0))
    );
  const longest = Math.max(...paragraphs.flat());
  const byLines: number[] = [];
  for (let step = Math.round(max * 10); step > 5; step--) {
    const size = step / 10;
    let lines = 0;
    for (const words of paragraphs) {
      lines++;
      let line = 0;
      for (const word of words) {
        const longer = line ? line + SPACE + word : word;
        if (line && longer * size > width) lines++;
        line = line && longer * size > width ? word : longer;
      }
    }
    if (longest * size <= width && lines * lineHeight * size <= height) byLines[lines] ??= size;
  }
  const best = Math.max(0.5, ...byLines.filter(Boolean));
  return byLines.find((size) => size >= best * (1 - giveUp)) ?? best;
}
