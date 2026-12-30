import { TriangleAlert } from "lucide-react";
import { ToggleField } from "@/components/ui/toggle";
import { adhanDurations, durationText, type CountdownPlan } from "@/lib/adhan-duration";
import { cn } from "@/lib/utils";
import { selectClass } from "./iqamah-extras";

const WHY_NONE = {
  "no-iqamah": "No iqamah",
  jumuah: "Jumu'ah instead",
  "no-time": "No time left",
};

/** How long the adhan screen stays, and the iqamah countdown that follows it. */
export function AdhanToIqamahFields({
  duration,
  onDurationChange,
  countdown,
  onCountdownChange,
  iqamahOn,
  plan,
  clock,
  isExample,
}: {
  /** Of the adhan, in minutes. 0 means no adhan screen. */
  duration: number;
  onDurationChange: (mins: number) => void;
  countdown: boolean;
  onCountdownChange: (on: boolean) => void;
  iqamahOn: boolean;
  plan: CountdownPlan[];
  /** Writes a time the way the mosque shows it. */
  clock: (time: string) => string;
  /** True while the mosque has no timetable, so the plan uses sample times. */
  isExample: boolean;
}) {
  const countsDown = iqamahOn && countdown;
  const hint =
    duration > 0
      ? `The adhan screen stays on for this long. Then ${countsDown ? "the iqamah countdown starts" : "the usual board comes back"}.`
      : countsDown
        ? "The iqamah countdown starts at the adhan."
        : "The usual board stays on at the adhan.";
  const without = plan.filter((p) => p.countdown === "no-time").map((p) => p.label);

  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="space-y-5">
        <div>
          <label htmlFor="adhan-duration" className="text-[15px] font-semibold text-foreground">
            Adhan duration
          </label>
          <select
            id="adhan-duration"
            aria-describedby="adhan-duration-hint"
            className={cn(selectClass, "mt-2")}
            value={duration}
            onChange={(e) => onDurationChange(Number(e.target.value))}
          >
            {adhanDurations(duration).map((mins) => (
              <option key={mins} value={mins}>
                {mins === 0 ? "No adhan screen" : durationText(mins)}
              </option>
            ))}
          </select>
          <p id="adhan-duration-hint" className="mt-2 text-sm text-muted-foreground">
            {hint}
          </p>
        </div>
        {iqamahOn ? (
          <ToggleField
            label="Full-screen iqamah countdown"
            description="Large digits that can be read from the back of the hall. The last minute shows only the seconds."
            checked={countdown}
            onChange={onCountdownChange}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Iqamah times are off, so there is no countdown. You can turn them on below.
          </p>
        )}
      </div>

      {countsDown && (
        <div>
          <table className="w-full text-sm">
            <caption className="text-left text-[15px] font-semibold text-foreground">
              {isExample ? "On an example day" : "Today"}
            </caption>
            <thead>
              <tr className="border-b border-border text-left text-[13px] text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">Prayer</th>
                <th scope="col" className="py-2 pr-3 font-medium">Adhan</th>
                <th scope="col" className="py-2 pr-3 font-medium">Countdown</th>
                <th scope="col" className="py-2 text-right font-medium">Iqamah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {plan.map(({ key, label, adhan, iqamah, countdown: from }) => (
                <tr key={key}>
                  <th scope="row" className="py-2.5 pr-3 text-left font-semibold text-foreground">{label}</th>
                  <td className="whitespace-nowrap py-2.5 pr-3">{clock(adhan)}</td>
                  <td className="py-2.5 pr-3">
                    {typeof from === "string" ? (
                      <span className={from === "no-time" ? "font-semibold" : "text-muted-foreground"}>
                        {WHY_NONE[from]}
                      </span>
                    ) : (
                      <>
                        {clock(from.from)}{" "}
                        <span className="block text-muted-foreground sm:ml-2 sm:inline">
                          for {durationText(from.mins)}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-2.5 text-right font-semibold text-primary">{iqamah ? clock(iqamah) : "Off"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {without.length > 0 && (
            <p
              role="status"
              className="mt-3 flex items-start gap-2.5 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2.5 text-sm text-foreground"
            >
              <TriangleAlert size={17} className="mt-0.5 shrink-0 text-[var(--gold-ink)]" aria-hidden="true" />
              {new Intl.ListFormat("en").format(without)} {without.length > 1 ? "have" : "has"} no countdown,
              because the adhan screen lasts until the iqamah. Choose a shorter adhan or a later iqamah.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
