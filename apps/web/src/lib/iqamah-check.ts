import { applyAdhanOffset, timeToSeconds, type IqamahRule } from "./display-utils";
import {
  dayKey,
  effectiveIqama,
  formatDayKey,
  IQAMAH_PRAYERS,
  type IqamahPrayer,
  type ScheduleDay,
} from "./schedule-utils";

/** Fewer minutes than this between adhan and a fixed iqamah is worth a warning. */
export const SHORTEST_WAIT = 5;

export interface IqamahClash {
  prayer: IqamahPrayer;
  iqamah: string;
  /** "before" the adhan, or too "close" after it. */
  kind: "before" | "close";
  /** The first date it happens, with that day's adhan. */
  from: string;
  adhan: string;
  /** How many days it happens on. */
  days: number;
}

interface CheckedConfig {
  iqama?: Record<string, unknown>;
  offsets?: Record<string, number | undefined>;
  regional?: { hijriAdjust?: number };
}

/** Minutes from adhan to iqamah, going the short way round midnight. */
function waitMinutes(adhan: string, iqamah: string): number {
  const minutes = (timeToSeconds(iqamah) - timeToSeconds(adhan)) / 60;
  return ((((minutes + 720) % 1440) + 1440) % 1440) - 720;
}

/**
 * Fixed iqamah times that the adhan catches up with during the given days, one entry per time.
 * Days before the adhan matter more than days too close to it, so they are reported instead.
 */
export function findIqamahClashes(days: ScheduleDay[], config: CheckedConfig): IqamahClash[] {
  if (!config.iqama || config.iqama.enabled === false) return [];
  const found = new Map<string, IqamahClash>();

  for (const day of days) {
    const date = dayKey(day);
    const rules = effectiveIqama(config.iqama, date, Number(config.regional?.hijriAdjust) || 0);
    for (const { key: prayer } of IQAMAH_PRAYERS) {
      const rule = rules[prayer] as IqamahRule | null | undefined;
      if (rule?.mode !== "fixed" || timeToSeconds(String(rule.value)) < 0) continue;
      const iqamah = String(rule.value);
      const adhan = applyAdhanOffset(day[prayer], config.offsets?.[prayer]);
      const wait = waitMinutes(adhan, iqamah);
      if (wait >= SHORTEST_WAIT) continue;

      const kind = wait < 0 ? "before" : "close";
      const known = found.get(`${prayer}:${iqamah}`);
      if (known?.kind === kind) known.days += 1;
      else if (!known || kind === "before") {
        found.set(`${prayer}:${iqamah}`, { prayer, iqamah, kind, from: date, adhan, days: 1 });
      }
    }
  }
  return [...found.values()].sort((a, b) => a.from.localeCompare(b.from));
}

export function describeClash(clash: IqamahClash): string {
  const label = IQAMAH_PRAYERS.find((p) => p.key === clash.prayer)?.label;
  const problem = clash.kind === "before" ? "comes before" : `is less than ${SHORTEST_WAIT} minutes after`;
  const date = formatDayKey(clash.from, { weekday: undefined, year: "numeric" });
  const when = clash.days === 1 ? `on ${date}` : `on ${clash.days} days, starting ${date}`;
  return `${label} iqamah at ${clash.iqamah} ${problem} the adhan ${when}, when the adhan is at ${clash.adhan}.`;
}
