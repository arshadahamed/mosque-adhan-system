/** Icons built by `scripts/build-lottie-icons.mjs` into `public/lottie`. */
export const LOTTIE_ICON_NAMES = [
  "mosque", "kaaba", "crescent", "star", "sun", "sunrise", "clock", "alarm", "hourglass",
  "compass", "adhan", "megaphone", "silence-phone", "tasbih", "media-reel", "display",
  "desktop", "security", "key", "calendar", "bell", "users", "settings", "gallery",
  "broadcast", "chart", "quran", "edit", "success", "globe", "phone",
  "weather-cloud", "weather-partly", "weather-rain", "weather-storm", "weather-snow",
] as const;

export type Lottie3DIconName = (typeof LOTTIE_ICON_NAMES)[number];

/** Maps WMO weather codes (Open-Meteo) to an icon. */
export function getWeatherLottieIcon(code: number | null, isDay?: boolean): Lottie3DIconName {
  if (code === null || code <= 1) return isDay === false ? "crescent" : "sun";
  if (code === 2) return isDay === false ? "weather-cloud" : "weather-partly";
  if (code <= 48) return "weather-cloud";
  if (code >= 95) return "weather-storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "weather-snow";
  return "weather-rain";
}
