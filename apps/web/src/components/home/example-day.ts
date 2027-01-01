import { useSyncExternalStore } from "react";
import type { PrayerEntry } from "@/components/display/kiosk-theme";

/** Sample times for the homepage screens. They belong to no real mosque and are labelled as examples. */
const day: Array<[key: string, label: string, arabic: string, adhan: string, iqamah: string]> = [
  ["fajr", "Fajr", "الفجر", "05:10", "05:30"],
  ["dhuhr", "Dhuhr", "الظهر", "12:15", "12:30"],
  ["asr", "Asr", "العصر", "15:35", "15:50"],
  ["maghrib", "Maghrib", "المغرب", "18:20", "18:25"],
  ["isha", "Isha", "العشاء", "19:40", "19:55"],
];

export const EXAMPLE_PRAYERS: PrayerEntry[] = day.map(([key, label, arabic, adhan, iqamaTime]) => ({
  key,
  label,
  arabic,
  adhan,
  iqamaTime,
  iqamaTag: "",
  hasIqamah: true,
}));

const subscribe = (cb: () => void) => {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
};

/** Seconds since 1970, or 0 while the server's HTML is still on screen. */
export function useEpochSecond(): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000),
    () => 0
  );
}
