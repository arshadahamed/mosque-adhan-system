import { useEffect, useState } from "react";

export interface Weather {
  temp: number | null;
  feelsLike: number | null;
  humidity: number | null;
  code: number | null;
  isDay: boolean;
}

export const NO_WEATHER: Weather = { temp: null, feelsLike: null, humidity: null, code: null, isDay: true };

type Reading = Weather & { readAt: number };

const CHECK_EVERY_MS = 5 * 60_000;
/** Older readings are hidden: yesterday's temperature is worse than none. */
const TOO_OLD_SEC = 3 * 3600;

const rounded = (value: unknown) => (typeof value === "number" ? Math.round(value) : null);

/** Reads an Open-Meteo reply. Null when it holds no current weather. */
export function readWeather(reply: unknown): Weather | null {
  const current = (reply as { current?: Record<string, unknown> })?.current;
  if (!current) return null;
  return {
    temp: rounded(current.temperature_2m),
    feelsLike: rounded(current.apparent_temperature),
    humidity: rounded(current.relative_humidity_2m),
    code: rounded(current.weather_code),
    isDay: current.is_day !== 0,
  };
}

export function recentWeather(reading: Reading | null, nowSec: number): Weather {
  if (!reading || nowSec - reading.readAt > TOO_OLD_SEC) return NO_WEATHER;
  const { temp, feelsLike, humidity, code, isDay } = reading;
  return { temp, feelsLike, humidity, code, isDay };
}

/** Current weather at a mosque, checked every five minutes. */
export function useWeather(
  place: { latitude?: number | null; longitude?: number | null },
  unit: "C" | "F",
  epochSec: number
): Weather {
  const [reading, setReading] = useState<Reading | null>(null);
  const { latitude, longitude } = place;

  useEffect(() => {
    if (latitude == null || longitude == null) return;
    let stopped = false;
    const check = async () => {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
            "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day" +
            `&temperature_unit=${unit === "F" ? "fahrenheit" : "celsius"}`
        );
        const weather = readWeather(await res.json());
        if (weather && !stopped) setReading({ ...weather, readAt: Math.floor(Date.now() / 1000) });
      } catch {
        // No connection. The last reading stays until it is too old.
      }
    };
    void check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("online", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("online", check);
    };
  }, [latitude, longitude, unit]);

  return recentWeather(reading, epochSec);
}
