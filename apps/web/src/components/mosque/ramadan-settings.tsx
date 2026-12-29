"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { timeLabel } from "@/components/display/kiosk-theme";
import { TaraweehOverlay } from "@/components/display/taraweeh-overlay";
import { Input } from "@/components/ui/input";
import { ScaledFrame } from "@/components/ui/scaled-frame";
import { ToggleField } from "@/components/ui/toggle";
import {
  addMinutes,
  type PhaseSettings,
  type PrayerPhaseInput,
  type SavedTaraweeh,
  type TaraweehMoment,
} from "@/lib/display-utils";
import { formatDayKey, nextRamadan, noonOf } from "@/lib/schedule-utils";
import {
  readTaraweeh,
  taraweehPlan,
  taraweehSample,
  type SetTimeProblem,
  type TaraweehEvening,
} from "@/lib/taraweeh";
import { cn } from "@/lib/utils";
import { selectClass } from "./iqamah-extras";

const heading = "text-[15px] font-semibold text-foreground";
const label = "block text-sm font-medium text-foreground";
const hint = "mt-1.5 max-w-[65ch] text-sm text-muted-foreground";

const longDate = (key: string) => formatDayKey(key, { weekday: undefined, year: "numeric" });
const shortDate = (key: string) => formatDayKey(key, { weekday: undefined });

interface Props {
  imsak: number;
  onImsakChange: (mins: number) => void;
  taraweeh: SavedTaraweeh;
  onTaraweehChange: (value: SavedTaraweeh) => void;
  /** Today at the mosque, as "YYYY-MM-DD". */
  today: string;
  /** The Tharaweeh evenings to come with their prayer times. Empty while there is no timetable. */
  evenings: TaraweehEvening[];
  /** Prayer times to show while there is no timetable. */
  example: PrayerPhaseInput[];
  /** What the page says now, saved or not. */
  settings: PhaseSettings;
  problem: SetTimeProblem | null;
  is24h: boolean;
}

/** Imsak and Tharaweeh, next to the Tharaweeh screens as they will look. */
export function RamadanFields({ imsak, onImsakChange, today, settings, ...rest }: Props) {
  const ramadan = nextRamadan(today, settings.regional?.hijriAdjust);
  return (
    <div className="space-y-6">
      {ramadan && (
        <p className="max-w-[65ch] text-sm text-muted-foreground">
          {ramadan.from <= today ? "This" : "The next"} Ramadan is {longDate(ramadan.from)} to {longDate(ramadan.to)} by
          your Hijri date setting. Ramadan mode starts and stops by itself.
        </p>
      )}
      <TaraweehFields today={today} settings={settings} {...rest} />
      <section aria-labelledby="imsak-heading" className="border-t border-border pt-5">
        <h3 id="imsak-heading" className={heading}>Imsak</h3>
        <div className="mt-3">
          <Minutes
            id="imsak"
            label="Minutes before Fajr"
            hint="Shown on the boards and the phone page. With 0, the main board shows it only in Ramadan."
            max={60}
            value={imsak}
            onChange={(mins) => onImsakChange(mins ?? 0)}
          />
        </div>
      </section>
    </div>
  );
}

function TaraweehFields({
  taraweeh: value,
  onTaraweehChange: onChange,
  today,
  evenings,
  example,
  settings,
  problem,
  is24h,
}: Omit<Props, "imsak" | "onImsakChange">) {
  const { enabled, start, countdown } = readTaraweeh(value);
  const typed = value.taraweeh ?? {};
  const set = (change: SavedTaraweeh["taraweeh"]) => onChange({ ...value, taraweeh: { ...typed, ...change } });
  const usualIsha = settings.durations?.isha ?? 15;
  const dhikr = settings.content?.invocationsAfterSunnah !== false;

  return (
    <section aria-labelledby="taraweeh-heading">
      <h3 id="taraweeh-heading" className={heading}>Tharaweeh</h3>
      <div className="mt-2">
        <ToggleField
          label="Show Tharaweeh on the screens"
          description="From the evening before the first fast until the last night of Ramadan."
          checked={enabled}
          onChange={(on) => set({ enabled: on })}
        />
      </div>

      {enabled && (
        <div className="mt-5 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-5">
            <div>
              <label htmlFor="taraweeh-start" className={label}>Tharaweeh begins</label>
              <div className="mt-1.5 grid grid-cols-[1.7fr_1fr] gap-2">
                <select
                  id="taraweeh-start"
                  className={selectClass}
                  value={start}
                  onChange={(e) => set({ start: e.target.value === "fixed" ? "fixed" : "after-isha" })}
                >
                  <option value="fixed">At a set time</option>
                  <option value="after-isha">Minutes after Isha ends</option>
                </select>
                {start === "fixed" ? (
                  <Input
                    type="time"
                    aria-label="Tharaweeh start time"
                    aria-describedby={problem ? "taraweeh-problem" : undefined}
                    value={value.taraweehTime ?? ""}
                    onChange={(e) => onChange({ ...value, taraweehTime: e.target.value })}
                    className="px-2 tabular-nums"
                  />
                ) : (
                  <MinutesInput
                    aria-label="Minutes from the end of Isha to Tharaweeh"
                    placeholder="10"
                    value={typed.minsAfterIsha}
                    onChange={(minsAfterIsha) => set({ minsAfterIsha })}
                  />
                )}
              </div>
              {problem && <Problem problem={problem} time={value.taraweehTime ?? ""} is24h={is24h} evenings={evenings} />}
            </div>

            <Minutes
              id="taraweeh-isha"
              label="Length of Isha on these nights"
              hint={`Minutes from the iqamah until Isha ends. Leave it empty for the usual ${usualIsha}.`}
              min={1}
              placeholder={String(usualIsha)}
              value={typed.ishaMins}
              onChange={(ishaMins) => set({ ishaMins })}
            />
            <Minutes
              id="taraweeh-length"
              label="Length of Tharaweeh"
              hint="Minutes, with Witr if you pray it together. After that the usual board comes back."
              min={1}
              placeholder="60"
              value={typed.duration}
              onChange={(duration) => set({ duration })}
            />
            <ToggleField
              label="Countdown screen after Isha"
              description={`Large digits from the end of Isha until Tharaweeh begins.${
                dhikr ? " On these nights it takes the place of the dhikr after Isha." : ""
              }`}
              checked={countdown}
              onChange={(on) => set({ countdown: on })}
            />
          </div>

          <Evening
            today={today}
            evening={evenings[0]?.evening}
            prayers={evenings[0]?.prayers ?? example}
            settings={settings}
            countdown={countdown}
            is24h={is24h}
          />
        </div>
      )}
    </section>
  );
}

const SCREENS: { phase: TaraweehMoment["phase"]; name: string }[] = [
  { phase: "before", name: "Countdown" },
  { phase: "during", name: "During the prayer" },
];

/** What happens on one evening: the screens, and when each of them comes. */
function Evening({
  today,
  evening,
  prayers,
  settings,
  countdown,
  is24h,
}: {
  today: string;
  evening?: string;
  prayers: PrayerPhaseInput[];
  settings: PhaseSettings;
  countdown: boolean;
  is24h: boolean;
}) {
  const [chosen, setChosen] = useState<TaraweehMoment["phase"]>("before");
  const phase = countdown ? chosen : "during";
  const plan = taraweehPlan(prayers, settings);
  const isha = prayers.find((p) => p.key === "isha");
  const clock = (seconds: number) => timeLabel(addMinutes("00:00", Math.floor(seconds / 60)), is24h);
  const wait = plan ? plan.begin - plan.ishaEnd : 0;
  const noCountdown = countdown && plan !== null && wait < 60;

  return (
    <div>
      <ScaledFrame title={phase === "before" ? "The Tharaweeh countdown with these settings" : "The screen during Tharaweeh"}>
        <TaraweehOverlay
          key={phase}
          moment={taraweehSample(phase, midnightOf(today), prayers, settings)}
          is24h={is24h}
        />
      </ScaledFrame>
      {countdown && (
        <div role="group" aria-label="Screen in the picture" className="mt-3 flex flex-wrap gap-1.5">
          {SCREENS.map(({ phase: id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={phase === id}
              onClick={() => setChosen(id)}
              className={cn(
                "h-11 cursor-pointer rounded-xl border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                phase === id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {plan && isha && (
        <table className="mt-5 w-full text-sm">
          <caption className="pb-1.5 text-left text-[15px] font-semibold text-foreground">
            {!evening ? "On an example evening" : evening === today ? "Tonight" : `On the first evening, ${formatDayKey(evening)}`}
          </caption>
          <tbody className="divide-y divide-border border-y border-border tabular-nums">
            {[
              ["Isha adhan", timeLabel(isha.adhan, is24h)],
              ...(isha.hasIqamah === false ? [] : [["Isha iqamah", timeLabel(isha.iqamaTime, is24h)]]),
              [countdown && !noCountdown ? "Isha ends, the countdown starts" : "Isha ends", clock(plan.ishaEnd)],
              ["Tharaweeh begins", clock(plan.begin)],
              ["The usual board comes back", clock(plan.end)],
            ].map(([what, when]) => (
              <tr key={what}>
                <th scope="row" className="py-2.5 pr-3 text-left font-normal text-foreground">{what}</th>
                <td className="whitespace-nowrap py-2.5 text-right font-semibold text-primary">{when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {noCountdown && (
        <p className="mt-2 text-sm text-muted-foreground">
          There is no countdown on this evening, because Tharaweeh begins as soon as Isha ends.
        </p>
      )}
    </div>
  );
}

const midnightOf = (key: string) => {
  const day = noonOf(key);
  day.setHours(0, 0, 0, 0);
  return day;
};

/** Why the set time is not kept, and what to choose instead. */
function Problem({
  problem,
  time,
  evenings,
  is24h,
}: {
  problem: SetTimeProblem;
  time: string;
  evenings: TaraweehEvening[];
  is24h: boolean;
}) {
  let text = "Set the time. Until then Tharaweeh is not shown.";
  if (problem.kind === "morning") {
    text = `${timeLabel(time, is24h)} is in the morning, so Tharaweeh is not shown. Choose ${timeLabel(problem.meant, is24h)} for the evening.`;
  }
  if (problem.kind === "early") {
    const { length, 0: first } = problem.evenings;
    let when = `on ${length} evenings, starting ${shortDate(first)}`;
    if (length === evenings.length) when = "on every evening";
    if (length === 1) when = `on ${shortDate(first)}`;
    text = `Isha ends later than this ${when}. Tharaweeh then begins as soon as Isha is over. Choose ${timeLabel(problem.suits, is24h)} or later to have one time for all of Ramadan.`;
  }
  return (
    <p
      id="taraweeh-problem"
      role="status"
      className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-foreground"
    >
      <TriangleAlert size={17} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
      {text}
    </p>
  );
}

type MinutesInputProps = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "min" | "type"> & {
  min?: number;
  /** Undefined while the field is empty. */
  value: number | undefined;
  onChange: (mins: number | undefined) => void;
};

/** A number of minutes. Leaving it with a number that is too small empties it. */
function MinutesInput({ min = 0, max = 240, value, onChange, className, ...props }: MinutesInputProps) {
  return (
    <Input
      type="number"
      min={min}
      max={max}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
      onBlur={() => value !== undefined && value < min && onChange(undefined)}
      className={cn("tabular-nums", className)}
      {...props}
    />
  );
}

function Minutes({
  id,
  label: name,
  hint: text,
  ...input
}: MinutesInputProps & { id: string; label: string; hint: string }) {
  return (
    <div>
      <label htmlFor={id} className={label}>{name}</label>
      <MinutesInput id={id} aria-describedby={`${id}-hint`} className="mt-1.5 w-32" {...input} />
      <p id={`${id}-hint`} className={hint}>{text}</p>
    </div>
  );
}
