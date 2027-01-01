import { useEffect, useState } from "react";
import type { ScheduleDay } from "./schedule-utils";

const MONTHS = 13;

/**
 * This month and the next twelve, for a screen that may not see the internet again for a long
 * time. Null if any month is missing, so a complete saved copy is never replaced by a partial one.
 */
export async function fetchYearAhead(
  api: string,
  mosqueId: string,
  today: string,
  get: (url: string) => Promise<Response> = (url) => fetch(url, { signal: AbortSignal.timeout(15_000) })
): Promise<ScheduleDay[] | null> {
  const [year, month] = today.split("-").map(Number);
  const days: ScheduleDay[] = [];
  try {
    for (let i = 0; i < MONTHS; i++) {
      const date = new Date(Date.UTC(year, month - 1 + i, 1));
      const res = await get(
        `${api}/mosques/${mosqueId}/prayer-times/${date.getUTCFullYear()}/${date.getUTCMonth() + 1}?estimate=1`
      );
      if (!res.ok) return null;
      days.push(...((await res.json()).data.days as ScheduleDay[]));
    }
  } catch {
    return null;
  }
  return days;
}

// ── Keeping it on the device ───────────────────────────────────────────────────

interface SavedYear {
  savedOn: string;
  days: ScheduleDay[];
}

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
const FIRST_CHECK_MS = 20_000;
/** Screens renew at different moments, so they do not all ask at midnight. */
const SPREAD_MS = 20 * 60_000;
const CHECK_EVERY_MS = 60 * 60_000;
const storageKey = (mosqueId: string) => `mawaqit:year-ahead:${mosqueId}`;

function readSavedYear(mosqueId: string): SavedYear | null {
  try {
    return JSON.parse(window.localStorage.getItem(storageKey(mosqueId)) ?? "null") as SavedYear | null;
  } catch {
    return null;
  }
}

/**
 * The saved year of times, renewed once a day. `today` is the date at the mosque; pass null to
 * switch this off.
 */
export function useYearAhead(mosqueId: string, today: string | null): ScheduleDay[] | undefined {
  const [days, setDays] = useState<ScheduleDay[]>();

  useEffect(() => {
    if (!today) return;
    let stopped = false;
    const renew = async () => {
      if (readSavedYear(mosqueId)?.savedOn === today) return;
      const fresh = await fetchYearAhead(API, mosqueId, today);
      if (!fresh || stopped) return;
      setDays(fresh);
      try {
        const saved: SavedYear = { savedOn: today, days: fresh };
        window.localStorage.setItem(storageKey(mosqueId), JSON.stringify(saved));
      } catch {
        // Storage is full or blocked. The coming weeks are still saved with the screen's data.
      }
    };
    const read = setTimeout(() => setDays((current) => current ?? readSavedYear(mosqueId)?.days), 0);
    const spread = readSavedYear(mosqueId) ? Math.random() * SPREAD_MS : 0;
    const first = setTimeout(renew, FIRST_CHECK_MS + spread);
    const timer = setInterval(renew, CHECK_EVERY_MS);
    return () => {
      stopped = true;
      clearTimeout(read);
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [mosqueId, today]);

  return days;
}
