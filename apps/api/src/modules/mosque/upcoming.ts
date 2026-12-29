import { z } from "zod";
import { isDateKey } from "../../lib/local-date.js";

/**
 * Dated entries kept inside existing config sections: iqamah changes in `iqama.changes`
 * and Friday speakers in `jumua.rota`. Screens apply them by date, so nothing has to run
 * at midnight for a change to take effect.
 */

const dateKey = z.string().refine(isDateKey, "Date must be a real date as YYYY-MM-DD");

export const iqamahChangeSchema = z
  .object({
    from: dateKey,
    prayer: z.enum(["fajr", "dhuhr", "asr", "maghrib", "isha"]),
    mode: z.enum(["fixed", "delay"]),
    value: z.union([
      z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:MM"),
      z.number().int().min(0).max(180),
    ]),
  })
  .refine((c) => (c.mode === "fixed") === (typeof c.value === "string"), {
    message: "Use a time for a fixed iqamah, or minutes for a delay",
    path: ["value"],
  });

export const fridayEntrySchema = z.object({
  date: dateKey.refine(
    (v) => new Date(`${v}T00:00:00Z`).getUTCDay() === 5,
    "Date must be a Friday"
  ),
  session: z.number().int().min(1).max(3).default(1),
  khateeb: z.string().trim().min(1).max(80),
  topic: z.string().trim().max(120).optional(),
});

export type IqamahChange = z.infer<typeof iqamahChangeSchema>;
export type FridayEntry = z.infer<typeof fridayEntrySchema>;
type Section = Record<string, unknown>;

const byDate = <T extends { from: string }>(a: T, b: T) => a.from.localeCompare(b.from);

/** Later entries win when two target the same date and prayer (or session). */
function dedupe<T>(items: T[], key: (item: T) => string): T[] {
  return [...new Map(items.map((item) => [key(item), item])).values()];
}

export function readIqamahChanges(iqama: Section): IqamahChange[] {
  return z.array(iqamahChangeSchema).catch([]).parse(iqama.changes ?? []).sort(byDate);
}

export function normaliseIqamahChanges(changes: IqamahChange[]): IqamahChange[] {
  return dedupe(changes, (c) => `${c.from}:${c.prayer}`).sort(byDate);
}

export function normaliseRota(rota: FridayEntry[], today: string): FridayEntry[] {
  return dedupe(
    rota.filter((r) => r.date >= today),
    (r) => `${r.date}:${r.session}`
  ).sort((a, b) => a.date.localeCompare(b.date) || a.session - b.session);
}

/** Moves changes that have already started into the normal rules, leaving only future ones. */
export function foldIqamahChanges(iqama: Section, today: string): Section {
  const changes = readIqamahChanges(iqama);
  if (changes.length === 0) return iqama;
  const next: Section = { ...iqama };
  for (const c of changes) {
    if (c.from <= today) next[c.prayer] = { mode: c.mode, value: c.value };
  }
  next.changes = changes.filter((c) => c.from > today);
  return next;
}
