import { describe, expect, it } from "vitest";
import { NO_WEATHER, readWeather, recentWeather } from "../use-weather";

const reply = {
  current: { temperature_2m: 6.6, apparent_temperature: 3.2, relative_humidity_2m: 81, weather_code: 3, is_day: 0 },
};

describe("weather", () => {
  it("reads the service's reply", () => {
    expect(readWeather(reply)).toEqual({ temp: 7, feelsLike: 3, humidity: 81, code: 3, isDay: false });
    expect(readWeather({ error: true })).toBeNull();
    expect(readWeather({ current: { temperature_2m: 6.6 } })).toEqual({ temp: 7, feelsLike: null, humidity: null, code: null, isDay: true });
  });

  it("disappears when it is too old to be true, as on a screen without internet", () => {
    const reading = { ...readWeather(reply)!, readAt: 1_000_000 };
    expect(recentWeather(reading, 1_000_000 + 2 * 3600).temp).toBe(7);
    expect(recentWeather(reading, 1_000_000 + 4 * 3600)).toEqual(NO_WEATHER);
    expect(recentWeather(null, 1_000_000)).toEqual(NO_WEATHER);
  });
});
