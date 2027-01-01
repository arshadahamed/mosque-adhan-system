"use client";

import { Plus, Trash2 } from "lucide-react";
import {
  formatDayKey,
  IQAMAH_PRAYERS,
  isCompleteTime,
  nextRamadan,
  type IqamahPrayer,
  type IqamahTime,
  type WeekdayIqamah,
} from "@/lib/schedule-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleField } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

/** Iqamah settings on top of the usual time per prayer, in the shape they are saved. */
export interface IqamahExtras {
  roundTo: number;
  roundMaghrib: boolean;
  weekdays: WeekdayIqamah[];
  ramadan: { enabled: boolean } & Partial<Record<IqamahPrayer, IqamahTime>>;
}

export function readIqamahExtras(iqama: Record<string, unknown>): IqamahExtras {
  const ramadan = (iqama.ramadan ?? {}) as Partial<IqamahExtras["ramadan"]>;
  return {
    roundTo: Number(iqama.roundTo) || 0,
    roundMaghrib: iqama.roundMaghrib === true,
    weekdays: Array.isArray(iqama.weekdays) ? iqama.weekdays.filter((w) => Array.isArray(w?.days)) : [],
    ramadan: { ...ramadan, enabled: ramadan.enabled === true },
  };
}

const WEEKDAYS = [
  { day: 1, short: "Mon", label: "Monday" },
  { day: 2, short: "Tue", label: "Tuesday" },
  { day: 3, short: "Wed", label: "Wednesday" },
  { day: 4, short: "Thu", label: "Thursday" },
  { day: 5, short: "Fri", label: "Friday" },
  { day: 6, short: "Sat", label: "Saturday" },
  { day: 0, short: "Sun", label: "Sunday" },
];

const heading = "text-[15px] font-semibold text-foreground";
const hint = "mt-0.5 max-w-[65ch] text-sm text-muted-foreground";
export const selectClass =
  "h-11 w-full rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const longDate = (key: string) => formatDayKey(key, { weekday: undefined, year: "numeric" });

/** A choice of fixed time or minutes after the adhan. `usual` adds "As usual" for leaving it alone. */
function TimeFields({
  name,
  time,
  usual,
  onChange,
}: {
  name: string;
  time: IqamahTime | undefined;
  usual?: boolean;
  onChange: (time: IqamahTime | undefined) => void;
}) {
  return (
    <div className="grid grid-cols-[1.4fr_1fr] gap-2">
      <select
        aria-label={`${name} iqamah`}
        className={cn(selectClass, !time && "col-span-2")}
        value={time?.mode ?? "usual"}
        onChange={(e) => {
          const mode = e.target.value;
          onChange(mode === "usual" ? undefined : mode === "fixed" ? { mode, value: "" } : { mode: "delay", value: 10 });
        }}
      >
        {usual && <option value="usual">As usual</option>}
        <option value="fixed">At a fixed time</option>
        <option value="delay">Minutes after the adhan</option>
      </select>
      {time?.mode === "fixed" && (
        <Input
          type="time"
          aria-label={`${name} iqamah time`}
          value={String(time.value)}
          onChange={(e) => onChange({ mode: "fixed", value: e.target.value })}
          className="px-2 tabular-nums"
        />
      )}
      {time?.mode === "delay" && (
        <Input
          type="number"
          min={0}
          max={180}
          aria-label={`${name} iqamah, minutes after the adhan`}
          value={time.value}
          onChange={(e) => onChange({ mode: "delay", value: e.target.value === "" ? "" : Number(e.target.value) })}
          className="tabular-nums"
        />
      )}
    </div>
  );
}

function rowProblem(row: WeekdayIqamah, later: WeekdayIqamah[]): string | null {
  if (row.days.length === 0) return "Choose at least one day.";
  if (!isCompleteTime(row)) return "Set the time. Until then the usual iqamah is used.";
  if (later.some((l) => l.prayer === row.prayer && l.days.some((d) => row.days.includes(d))))
    return "Another row below covers the same prayer and day, and is used instead.";
  return null;
}

export function IqamahExtrasFields({
  value,
  onChange,
  today,
  hijriAdjust,
}: {
  value: IqamahExtras;
  onChange: (value: IqamahExtras) => void;
  today: string;
  hijriAdjust: number;
}) {
  const { roundTo, roundMaghrib, weekdays, ramadan } = value;
  const next = nextRamadan(today, hijriAdjust);
  const setRow = (index: number, change: Partial<WeekdayIqamah>) =>
    onChange({ ...value, weekdays: weekdays.map((w, i) => (i === index ? { ...w, ...change } : w)) });

  return (
    <div className="space-y-6 border-t border-border pt-5">
      <section aria-labelledby="round-heading">
        <h3 id="round-heading" className={heading}>Round iqamah times</h3>
        <p className={hint}>
          Makes times easier to remember, such as 12:35 instead of 12:32. This only changes iqamahs set as minutes
          after the adhan, and never makes the wait shorter.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          <select
            aria-labelledby="round-heading"
            className={cn(selectClass, "sm:w-72")}
            value={roundTo}
            onChange={(e) => onChange({ ...value, roundTo: Number(e.target.value) })}
          >
            <option value={0}>Do not round</option>
            <option value={5}>Up to the next 5 minutes</option>
            <option value={10}>Up to the next 10 minutes</option>
          </select>
          {roundTo > 0 && (
            <ToggleField
              label="Round Maghrib too"
              checked={roundMaghrib}
              onChange={(on) => onChange({ ...value, roundMaghrib: on })}
            />
          )}
        </div>
      </section>

      <section aria-labelledby="weekday-heading">
        <h3 id="weekday-heading" className={heading}>Different times on some days</h3>
        <p className={hint}>For example, a later Fajr iqamah at the weekend. Other days keep the usual time.</p>
        {weekdays.length > 0 && (
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {weekdays.map((row, i) => {
              const prayer = IQAMAH_PRAYERS.find((p) => p.key === row.prayer)?.label ?? row.prayer;
              const problem = rowProblem(row, weekdays.slice(i + 1));
              return (
                <li key={i} className="py-4">
                  <div className="grid grid-cols-[1fr_auto] items-start gap-3 lg:grid-cols-[9rem_1fr_20rem_auto]">
                    <select
                      aria-label="Prayer"
                      className={selectClass}
                      value={row.prayer}
                      onChange={(e) => setRow(i, { prayer: e.target.value as IqamahPrayer })}
                    >
                      {IQAMAH_PRAYERS.map((p) => (
                        <option key={p.key} value={p.key}>{p.label}</option>
                      ))}
                    </select>
                    <div
                      role="group"
                      aria-label={`Days for ${prayer}`}
                      className="col-span-2 row-start-2 flex flex-wrap gap-1.5 lg:col-span-1 lg:row-start-auto"
                    >
                      {WEEKDAYS.map(({ day, short, label }) => {
                        const on = row.days.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            aria-pressed={on}
                            aria-label={label}
                            onClick={() =>
                              setRow(i, { days: on ? row.days.filter((d) => d !== day) : [...row.days, day] })
                            }
                            className={cn(
                              "h-11 min-w-12 cursor-pointer rounded-xl border px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              on
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                            )}
                          >
                            {short}
                          </button>
                        );
                      })}
                    </div>
                    <div className="col-span-2 lg:col-span-1">
                      <TimeFields
                        name={prayer}
                        time={{ mode: row.mode, value: row.value }}
                        onChange={(time) => time && setRow(i, time)}
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove the ${prayer} times for some days`}
                      onClick={() => onChange({ ...value, weekdays: weekdays.filter((_, j) => j !== i) })}
                      className="col-start-2 row-start-1 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:col-start-auto lg:row-start-auto"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                  {problem && <p className="mt-2 text-sm font-medium text-[var(--gold-ink)]">{problem}</p>}
                </li>
              );
            })}
          </ul>
        )}
        <Button
          type="button"
          variant="outline"
          className="mt-3"
          onClick={() =>
            onChange({ ...value, weekdays: [...weekdays, { prayer: "fajr", days: [], mode: "fixed", value: "" }] })
          }
        >
          <Plus size={16} /> Add days
        </Button>
      </section>

      <section aria-labelledby="ramadan-heading">
        <h3 id="ramadan-heading" className={heading}>Ramadan</h3>
        <div className="mt-2">
          <ToggleField
            label="Use different iqamah times in Ramadan"
            checked={ramadan.enabled}
            onChange={(enabled) => onChange({ ...value, ramadan: { ...ramadan, enabled } })}
          />
        </div>
        {ramadan.enabled && (
          <>
            <p className={cn(hint, "mt-2")}>
              {next &&
                `${next.from <= today ? "This" : "The next"} Ramadan is ${longDate(next.from)} to ${longDate(next.to)} by your Hijri date setting. `}
              The times start and stop by themselves. Isha changes from the evening before the first fast, for
              Tharaweeh.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {IQAMAH_PRAYERS.map(({ key, label }) => (
                <div key={key}>
                  <p className="mb-1.5 text-sm font-medium text-foreground">{label}</p>
                  <TimeFields
                    usual
                    name={`Ramadan ${label}`}
                    time={ramadan[key]}
                    onChange={(time) => onChange({ ...value, ramadan: { ...ramadan, [key]: time } })}
                  />
                  {ramadan[key] && !isCompleteTime(ramadan[key]) && (
                    <p className="mt-1.5 text-sm font-medium text-[var(--gold-ink)]">
                      Set the time. Until then the usual iqamah is used.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
