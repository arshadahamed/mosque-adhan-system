import { applyPhaseSettings, prayerTimeline, type PhaseSettings, type PrayerPhaseInput } from "./display-utils";

/** Adhan durations to choose from, in minutes. 0 means no adhan screen. A saved duration is kept. */
export function adhanDurations(saved: number): number[] {
  const usual = [0, ...Array.from({ length: 19 }, (_, i) => 1 + i / 2)];
  return [...new Set([...usual, saved])].sort((a, b) => a - b);
}

export function durationText(mins: number): string {
  const seconds = Math.round(mins * 60);
  const parts = [
    [Math.floor(seconds / 60), "min"],
    [seconds % 60, "sec"],
  ] as const;
  return parts.flatMap(([n, unit]) => (n ? [`${n} ${unit}`] : [])).join(" ");
}

function clockText(seconds: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const hm = `${pad(Math.floor(seconds / 3600) % 24)}:${pad(Math.floor(seconds / 60) % 60)}`;
  return seconds % 60 ? `${hm}:${pad(seconds % 60)}` : hm;
}

export interface CountdownPlan {
  key: string;
  label: string;
  adhan: string;
  iqamah: string | null;
  /** When the iqamah countdown starts and how long it runs, or why there is none. */
  countdown: { from: string; mins: number } | "no-iqamah" | "jumuah" | "no-time";
}

/** What the adhan duration means for each prayer on a day, by the same rules as the screens. */
export function countdownPlan(
  day: Date,
  prayers: PrayerPhaseInput[],
  settings: PhaseSettings
): CountdownPlan[] {
  return applyPhaseSettings(day, prayers, settings).flatMap((prayer) => {
    const times = prayerTimeline(prayer, { athanDurationMins: settings.athan?.duration });
    if (!times) return [];
    const seconds = times.iqamah - times.adhanEnd;
    let countdown: CountdownPlan["countdown"] = { from: clockText(times.adhanEnd), mins: seconds / 60 };
    if (prayer.hasIqamah === false) countdown = "no-iqamah";
    else if (prayer.prayedHere === false) countdown = "jumuah";
    else if (seconds <= 0) countdown = "no-time";
    return [
      {
        key: prayer.key,
        label: prayer.label,
        adhan: prayer.adhan,
        iqamah: prayer.hasIqamah === false ? null : prayer.iqamaTime,
        countdown,
      },
    ];
  });
}
