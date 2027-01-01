"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { JumuaOverlay } from "@/components/display/kiosk-overlays";
import { timeLabel } from "@/components/display/kiosk-theme";
import { Input } from "@/components/ui/input";
import { ScaledFrame } from "@/components/ui/scaled-frame";
import { addMinutes, type JumuahMoment } from "@/lib/display-utils";
import { speakerSlot, speakerText, type SpeakerEdits, type SpeakerText } from "@/lib/jumuah";
import { formatDayKey, nextFridays, type FridayEntry } from "@/lib/schedule-utils";
import { TodayAtMosque } from "./mosque-now";
import { PictureChoice } from "./picture-choice";

const SCREENS: { id: JumuahMoment["phase"]; name: string }[] = [
  { id: "before", name: "Before the khutbah" },
  { id: "during", name: "During the khutbah" },
];

interface Props {
  mosqueId: string;
  mosqueName: string;
  /** Today at the mosque, as "YYYY-MM-DD". */
  today: string;
  timezone: string;
  /** Jumu'ah times in order. Empty when Jumu'ah is at Dhuhr. */
  times: string[];
  dhuhr: string;
  is24h: boolean;
  /** Which of the two Jumu'ah screens are switched on. */
  screens: { before: boolean; during: boolean };
  rota: FridayEntry[];
  edits: SpeakerEdits;
  onChange: (edits: SpeakerEdits) => void;
  /** Point out a topic that has no khateeb. Set after someone tries to save it. */
  showMissing: boolean;
}

function whereItShows({ before, during }: Props["screens"]): string {
  if (before && during) return "Shown in large text on the Jumu'ah screen, from 20 minutes before until the prayer ends.";
  if (before) return "Shown in large text on the Jumu'ah screen, in the 20 minutes before Jumu'ah.";
  if (during)
    return "Shown in large text on the Jumu'ah screen during the khutbah and prayer. Turn on the reminder below to show it 20 minutes earlier too.";
  return "Both Jumu'ah screens below are off, so this shows only in small text, on most displays and the mobile page. Turn one on to show it in large text.";
}

/** The coming Friday's khateeb and topic, next to the Jumu'ah screen as it will look. */
export function FridaySpeakerFields({
  mosqueId,
  mosqueName,
  today,
  timezone,
  times,
  dhuhr,
  is24h,
  screens,
  rota,
  edits,
  onChange,
  showMissing,
}: Props) {
  const [session, setSession] = useState(1);
  const [chosen, setChosen] = useState<JumuahMoment["phase"]>("before");
  const [friday] = nextFridays(today, 1);
  const rows = times.length > 1 ? times : [times[0] ?? dhuhr];
  const shown = Math.min(session, rows.length);
  const preview = speakerText(rota, edits, friday, shown);
  const both = screens.before && screens.during;
  const phase = both ? chosen : screens.during ? "during" : "before";

  const edit = (row: number, change: Partial<SpeakerText>) => {
    setSession(row);
    onChange({ ...edits, [speakerSlot(friday, row)]: { ...speakerText(rota, edits, friday, row), ...change } });
  };

  return (
    <section aria-labelledby="khateeb-heading" className="border-t border-border pt-5">
      <h3 id="khateeb-heading" className="text-[15px] font-semibold text-foreground">
        Khateeb and topic for {friday === today ? "today" : "this Friday"}, {formatDayKey(friday, { weekday: undefined })}
      </h3>
      <TodayAtMosque timezone={timezone} is24h={is24h} className="mt-0.5" />
      <p className="mt-2 max-w-[65ch] text-sm text-muted-foreground">{whereItShows(screens)}</p>

      <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {rows.map((time, i) => {
            const row = i + 1;
            const slot = speakerSlot(friday, row);
            const value = speakerText(rota, edits, friday, row);
            const at = rows.length > 1 ? `, ${timeLabel(time, is24h)}` : "";
            const missing = showMissing && value.topic.trim() !== "" && value.khateeb.trim() === "";
            return (
              <div key={row} className="space-y-3" onFocus={() => setSession(row)}>
                <div>
                  <label htmlFor={`khateeb-${slot}`} className="mb-1.5 block text-sm font-medium text-foreground">
                    Khateeb{at}
                  </label>
                  <Input
                    id={`khateeb-${slot}`}
                    dir="auto"
                    value={value.khateeb}
                    maxLength={80}
                    aria-invalid={missing}
                    aria-describedby={missing ? `missing-${slot}` : undefined}
                    onChange={(e) => edit(row, { khateeb: e.target.value })}
                  />
                  {missing && (
                    <p id={`missing-${slot}`} className="mt-1.5 text-sm font-medium text-red-700 dark:text-red-300">
                      Add the khateeb for this topic, or empty the topic.
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor={`topic-${slot}`} className="mb-1.5 block text-sm font-medium text-foreground">
                    Topic{at} (optional)
                  </label>
                  <Input
                    id={`topic-${slot}`}
                    dir="auto"
                    value={value.topic}
                    maxLength={120}
                    onChange={(e) => edit(row, { topic: e.target.value })}
                  />
                </div>
              </div>
            );
          })}
          <p className="text-sm text-muted-foreground">
            For later Fridays, use{" "}
            <Link
              href={`/dashboard/mosques/${mosqueId}/schedule`}
              className="inline-flex items-center gap-0.5 font-semibold text-primary hover:underline"
            >
              Planned changes <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </p>
        </div>

        <div>
          <ScaledFrame title={`The Jumu'ah screen ${phase} the khutbah, with this khateeb and topic`}>
            <JumuaOverlay
              jumuah={{
                phase,
                time: rows[shown - 1],
                // As the screen looks a quarter of an hour into the khutbah
                clock: addMinutes(rows[shown - 1], 15),
                speaker: preview.khateeb.trim()
                  ? { khateeb: preview.khateeb.trim(), topic: preview.topic.trim() || undefined }
                  : undefined,
              }}
              is24h={is24h}
              mosqueName={mosqueName}
            />
          </ScaledFrame>
          {both && <PictureChoice options={SCREENS} value={phase} onChange={setChosen} />}
        </div>
      </div>
    </section>
  );
}
