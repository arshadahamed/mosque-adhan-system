export function addMinutes(time: string, minutes: number): string {
  if (!time || !time.includes(":")) return time;
  const [h, m] = time.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return time;
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(total / 60) % 24;
  const mm = total % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function timeToSeconds(hhmm: string | undefined): number {
  if (!hhmm || !hhmm.includes(":")) return -1;
  const [h, m] = hhmm.split(":").map(Number);
  return isNaN(h) || isNaN(m) ? -1 : h * 3600 + m * 60;
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

/** The large iqamah countdown: minutes and seconds, then in the last minute only the seconds. */
export function iqamahDigits(secondsLeft: number): Array<{ digits: string; unit: "min" | "sec" }> {
  const s = Math.max(0, secondsLeft);
  if (s < 60) return [{ digits: String(s), unit: "sec" }];
  return [
    { digits: String(Math.floor(s / 60)).padStart(2, "0"), unit: "min" },
    { digits: String(s % 60).padStart(2, "0"), unit: "sec" },
  ];
}

export interface NextPrayer {
  key: string;
  label: string;
  secondsUntil: number;
  /** True once today's prayers are over and `secondsUntil` counts to tomorrow's Fajr. */
  isTomorrow: boolean;
}

export function getNextPrayer(
  prayers: Array<{ key: string; label: string; adhan: string }>,
  now: Date,
  tomorrow: { fajr: string } | null
): NextPrayer | null {
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  for (const prayer of prayers) {
    const [h, m] = prayer.adhan.split(":").map(Number);
    const prayerSeconds = h * 3600 + m * 60;
    if (prayerSeconds > nowSeconds) {
      return { key: prayer.key, label: prayer.label, secondsUntil: prayerSeconds - nowSeconds, isTomorrow: false };
    }
  }

  if (tomorrow) {
    const [h, m] = tomorrow.fajr.split(":").map(Number);
    const fajrSeconds = h * 3600 + m * 60;
    const secondsUntilMidnight = 86400 - nowSeconds;
    return {
      key: "fajr",
      label: "Fajr",
      secondsUntil: secondsUntilMidnight + fajrSeconds,
      isTomorrow: true,
    };
  }

  return null;
}

/**
 * After Isha the countdown targets tomorrow's Fajr, so the displayed Fajr adhan and
 * iqamah must be tomorrow's too. Use the result for display only, never for phase logic.
 */
export function rollFajrToTomorrow<T extends { key: string; adhan: string }>(
  prayers: T[],
  next: NextPrayer | null,
  tomorrowFajr: string | null,
  iqamaEnabled: boolean,
  fajrIqamahRule: RawIqamahValue
): T[] {
  if (!next?.isTomorrow || !tomorrowFajr) return prayers;
  return prayers.map((p) =>
    p.key === "fajr"
      ? {
          ...p,
          adhan: tomorrowFajr,
          ...resolveIqamahDetail(tomorrowFajr, iqamaEnabled, fajrIqamahRule),
        }
      : p
  );
}

export function applyHijriAdjust(date: Date, adjustDays: number): Date {
  if (adjustDays === 0) return date;
  return new Date(date.getTime() + adjustDays * 86_400_000);
}

let hijriMonthFormat: Intl.DateTimeFormat | null = null;

/** Whether a wall-clock date falls in Ramadan, counted with the mosque's own Hijri adjustment. */
export function isRamadanDay(zonedDate: Date, hijriAdjustDays = 0): boolean {
  try {
    hijriMonthFormat ??= new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric" });
    // A device without this calendar falls back to the usual one, where month 9 is September.
    if (hijriMonthFormat.resolvedOptions().calendar !== "islamic-umalqura") return false;
    const parts = hijriMonthFormat.formatToParts(applyHijriAdjust(zonedDate, hijriAdjustDays));
    return parts.find((p) => p.type === "month")?.value === "9";
  } catch {
    return false;
  }
}

export interface IqamahRule {
  mode?: "delay" | "fixed" | "none";
  value?: number | string;
  /** Move a delayed iqamah up to the next multiple of this many minutes. */
  roundTo?: number;
}

export type RawIqamahValue = number | boolean | IqamahRule | null | undefined;

/**
 * Resolves Iqamah time cleanly from either structured `{ mode, value }` or legacy numeric delay minutes.
 */
export function computeIqamah(adhan: string, rule?: RawIqamahValue): string | null {
  if (!adhan || rule === undefined || rule === null || typeof rule === "boolean") return null;
  if (typeof rule === "number") {
    if (!Number.isFinite(rule)) return null;
    return addMinutes(adhan, rule);
  }
  if (rule.mode === "none") return null;
  if (rule.mode === "fixed" && typeof rule.value === "string" && /^\d{2}:\d{2}$/.test(rule.value.trim())) {
    return rule.value.trim();
  }
  if (rule.mode === "delay" || rule.mode === undefined) {
    const mins = typeof rule.value === "number" ? rule.value : Number(rule.value ?? 0);
    if (!Number.isFinite(mins)) return null;
    const time = addMinutes(adhan, mins);
    const over = rule.roundTo ? (timeToSeconds(time) / 60) % rule.roundTo : 0;
    return over > 0 ? addMinutes(time, rule.roundTo! - over) : time;
  }
  return null;
}

export function resolveIqamahDetail(
  adhan: string,
  iqamaEnabled: boolean,
  rawRule: RawIqamahValue
): { iqamaTime: string; iqamaTag: string; hasIqamah: boolean } {
  if (!iqamaEnabled) return { iqamaTime: adhan, iqamaTag: "", hasIqamah: false };
  if (typeof rawRule === "number") {
    return {
      iqamaTime: addMinutes(adhan, rawRule),
      iqamaTag: rawRule > 0 ? `+${rawRule}m` : "AT ADHAN",
      hasIqamah: true,
    };
  }
  if (rawRule && typeof rawRule === "object") {
    if (rawRule.mode === "none") {
      return { iqamaTime: adhan, iqamaTag: "", hasIqamah: false };
    }
    const computed = computeIqamah(adhan, rawRule);
    if (!computed) return { iqamaTime: adhan, iqamaTag: "", hasIqamah: false };
    if (rawRule.mode === "fixed") {
      return { iqamaTime: computed, iqamaTag: "FIXED", hasIqamah: true };
    }
    // Counted from the result, so a rounded iqamah shows the real wait.
    const mins = ((timeToSeconds(computed) - timeToSeconds(adhan)) / 60 + 1440) % 1440;
    return {
      iqamaTime: computed,
      iqamaTag: mins > 0 ? `+${mins}m` : "AT ADHAN",
      hasIqamah: true,
    };
  }
  return { iqamaTime: adhan, iqamaTag: "", hasIqamah: true };
}

/**
 * Applies manual per-prayer Adhan minute adjustments (`config.offsets`) safely.
 */
export function applyAdhanOffset(adhan: string, offsetMinutes?: number | null): string {
  if (!offsetMinutes || !Number.isFinite(offsetMinutes)) return adhan;
  return addMinutes(adhan, Math.round(offsetMinutes));
}

export type KioskPhaseMode =
  | "NORMAL"
  | "PRE_ADHAN"
  | "ADHAN_CALLING"
  | "IQAMAH_COUNTDOWN"
  | "SILENCE"
  | "PRAYER_DARK"
  | "POST_PRAYER_DHIKR"
  | "JUMUAH"
  | "TARAWEEH";

export interface PrayerPhaseInput {
  key: string;
  label: string;
  adhan: string;
  iqamaTime: string;
  hasIqamah?: boolean;
  athanEnabled?: boolean;
  /** False when only the adhan is called, such as Dhuhr on a Friday, when Jumu'ah is prayed. */
  prayedHere?: boolean;
}

export interface KioskPhaseConfig {
  /** Minutes before Adhan to trigger PRE_ADHAN amber beacon (default 10) */
  preAdhanMins?: number;
  /** Duration in minutes for the Adhan calling state (default 3; 0 disables) */
  athanDurationMins?: number;
  /** Whether fullscreen Iqamah countdown screen is shown between Adhan and Iqamah */
  iqamaCountdownEnabled?: boolean;
  /** Duration in seconds for the "Silence Your Phone" signal at Iqamah time (default 15) */
  silenceDisplaySecs?: number;
  /** Whether Black Screen activates during prayer */
  blackScreenEnabled?: boolean;
  /** Estimated duration in minutes of each prayer (used for Black Screen window) */
  prayerDurations?: Record<string, number | undefined>;
  /** Whether to show Post-Prayer Dhikr / Invocations after Black Screen ends */
  invocationsAfterSunnah?: boolean;
  /** Duration in minutes for Post-Prayer Dhikr overlay (default 5) */
  dhikrDurationMins?: number;
}

/** The full screen for Jumu'ah: a reminder before the khutbah, then a dimmed screen during it. */
export interface JumuahMoment {
  phase: "before" | "during";
  /** When it begins, "HH:MM". */
  time: string;
  /** The time now, "HH:MM". */
  clock: string;
  speaker?: { khateeb: string; topic?: string };
}

/** The full screen for Tharaweeh: a countdown when Isha has ended, then a still screen during the prayer. */
export interface TaraweehMoment {
  phase: "before" | "during";
  /** When it begins, "HH:MM". */
  time: string;
  /** The time now, "HH:MM". */
  clock: string;
  /** The fast that follows this night, moved by the mosque's Hijri adjustment. */
  night: Date;
  /** Until it begins, or until it is over. */
  secondsLeft: number;
  /** Length of the whole countdown, or of the prayer. */
  total: number;
}

export interface KioskPhaseResult<T extends PrayerPhaseInput = PrayerPhaseInput> {
  mode: KioskPhaseMode;
  prayer?: T;
  jumuah?: JumuahMoment;
  taraweeh?: TaraweehMoment;
  secondsRemaining?: number;
  secondsUntilIqamah?: number;
}

const DEFAULT_PRAYER_DURATIONS: Record<string, number> = {
  fajr: 15,
  dhuhr: 12,
  asr: 12,
  maghrib: 10,
  isha: 15,
};

const DAY_SECONDS = 86_400;
/** An iqamah earlier on the clock than its adhan, but within this long of it, is after midnight. */
const LONGEST_WAIT_OVER_MIDNIGHT = 3 * 3600;

/**
 * When each moment around one prayer begins, in seconds since midnight. Values run past
 * 86,400 when a late Isha crosses into the next day.
 */
export function prayerTimeline(prayer: PrayerPhaseInput, cfg: KioskPhaseConfig = {}) {
  const adhan = timeToSeconds(prayer.adhan);
  if (adhan < 0) return null;

  const iqamahOnClock = timeToSeconds(prayer.iqamaTime);
  let wait = prayer.hasIqamah === false || iqamahOnClock < 0 ? 0 : iqamahOnClock - adhan;
  if (wait < 0 && wait + DAY_SECONDS <= LONGEST_WAIT_OVER_MIDNIGHT) wait += DAY_SECONDS;

  // The adhan screen never runs past iqamah. Without an iqamah, the prayer follows the adhan.
  const shown = prayer.athanEnabled === false ? 0 : Math.max(0, cfg.athanDurationMins ?? 3) * 60;
  const adhanEnd = adhan + (wait > 0 ? Math.min(shown, wait) : shown);
  const iqamah = wait > 0 ? adhan + wait : adhanEnd;

  const prayerMins = cfg.prayerDurations?.[prayer.key] ?? DEFAULT_PRAYER_DURATIONS[prayer.key] ?? 12;
  const silenceEnd = iqamah + Math.max(5, cfg.silenceDisplaySecs ?? 15);
  const prayerEnd = silenceEnd + Math.max(0, prayerMins) * 60;
  const dhikrEnd = prayerEnd + Math.max(1, cfg.dhikrDurationMins ?? 5) * 60;
  return { adhan, adhanEnd, iqamah, silenceEnd, prayerEnd, dhikrEnd };
}

/**
 * Which moment the screens are in:
 *   NORMAL → PRE_ADHAN → ADHAN_CALLING → IQAMAH_COUNTDOWN → SILENCE → PRAYER_DARK → POST_PRAYER_DHIKR → NORMAL
 */
export function computeKioskPhase<T extends PrayerPhaseInput>(
  zonedNow: Date,
  prayers: T[],
  cfg: KioskPhaseConfig = {}
): KioskPhaseResult<T> {
  const nowSec = zonedNow.getHours() * 3600 + zonedNow.getMinutes() * 60 + zonedNow.getSeconds();
  const preAdhanSec = Math.max(0, cfg.preAdhanMins ?? 10) * 60;

  for (const prayer of prayers) {
    const m = prayerTimeline(prayer, cfg);
    if (!m) continue;
    // Shortly after midnight, last night's Isha may still be under way.
    const t = nowSec + DAY_SECONDS < m.dhikrEnd ? nowSec + DAY_SECONDS : nowSec;
    if (t < m.adhan - preAdhanSec || t >= m.dhikrEnd) continue;

    if (t < m.adhan) return { mode: "PRE_ADHAN", prayer, secondsRemaining: m.adhan - t };
    if (t < m.adhanEnd) {
      return {
        mode: "ADHAN_CALLING",
        prayer,
        secondsRemaining: m.adhanEnd - t,
        secondsUntilIqamah: m.iqamah - t,
      };
    }
    if (prayer.prayedHere === false) continue;
    if (t < m.iqamah) {
      if (cfg.iqamaCountdownEnabled === false) continue;
      return {
        mode: "IQAMAH_COUNTDOWN",
        prayer,
        secondsUntilIqamah: m.iqamah - t,
        secondsRemaining: m.iqamah - t,
      };
    }
    if (t < m.silenceEnd) return { mode: "SILENCE", prayer, secondsRemaining: m.silenceEnd - t };
    if (t < m.prayerEnd) {
      if (cfg.blackScreenEnabled === false) continue;
      return { mode: "PRAYER_DARK", prayer, secondsRemaining: m.prayerEnd - t };
    }
    if (cfg.invocationsAfterSunnah && m.prayerEnd > m.silenceEnd) {
      return { mode: "POST_PRAYER_DHIKR", prayer, secondsRemaining: m.dhikrEnd - t };
    }
  }

  return { mode: "NORMAL" };
}

/** Tharaweeh as it is saved, together with the Eid settings. `readTaraweeh` fills in what is missing. */
export interface SavedTaraweeh {
  taraweehTime?: string;
  taraweeh?: {
    enabled?: boolean;
    start?: "fixed" | "after-isha";
    minsAfterIsha?: number;
    ishaMins?: number;
    duration?: number;
    countdown?: boolean;
  } | null;
}

/** The saved settings that decide what the screens show around a prayer. */
export interface PhaseSettings {
  athan?: {
    duration?: number;
    preAdhanMins?: number;
    [enabled: `${string}Enabled`]: boolean | undefined;
  } | null;
  iqama?: { countdown?: boolean; displaySecs?: number } | null;
  jumua?: Record<string, unknown> | null;
  durations?: Record<string, number | undefined> | null;
  display?: { blackScreen?: boolean } | null;
  content?: { invocationsAfterSunnah?: boolean; dhikrDurationMins?: number } | null;
  regional?: { hijriAdjust?: number } | null;
  eid?: SavedTaraweeh | null;
}

/** Marks each prayer with the settings of its own: no adhan screen, or only the adhan. */
export function applyPhaseSettings<T extends PrayerPhaseInput>(
  zonedNow: Date,
  prayers: T[],
  { athan, jumua }: PhaseSettings
): T[] {
  const jumuahToday = zonedNow.getDay() === 5 && jumua?.enabled !== false;
  return prayers.map((p) => ({
    ...p,
    athanEnabled: athan?.[`${p.key}Enabled`] !== false,
    prayedHere: !(jumuahToday && p.key === "dhuhr"),
  }));
}

/** The saved settings as the phases need them. */
export function phaseConfig({ athan, iqama, durations, display, content }: PhaseSettings): KioskPhaseConfig {
  return {
    preAdhanMins: athan?.preAdhanMins,
    athanDurationMins: athan?.duration,
    iqamaCountdownEnabled: iqama?.countdown,
    silenceDisplaySecs: Number(iqama?.displaySecs) >= 5 ? iqama?.displaySecs : undefined,
    blackScreenEnabled: display?.blackScreen,
    prayerDurations: durations ?? undefined,
    invocationsAfterSunnah: content?.invocationsAfterSunnah,
    dhikrDurationMins: content?.dhikrDurationMins,
  };
}

/**
 * The current moment around a prayer, by a mosque's own settings. Screens add Jumu'ah and
 * Tharaweeh with `screenPhase`.
 */
export function mosquePhase<T extends PrayerPhaseInput>(
  zonedNow: Date,
  prayers: T[],
  settings?: PhaseSettings | null
): KioskPhaseResult<T> {
  return computeKioskPhase(
    zonedNow,
    applyPhaseSettings(zonedNow, prayers, settings ?? {}),
    phaseConfig(settings ?? {})
  );
}

/**
 * Returns a Date-compatible representation of wall-clock time in a given IANA timezone,
 * so getHours()/getMinutes()/getSeconds()/getDay() reflect the mosque's actual local time.
 */
export function getZonedWallDate(now: Date, timezone?: string): Date {
  if (!timezone) return now;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const get = (type: string) =>
      parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);
    return new Date(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") % 24,
      get("minute"),
      get("second")
    );
  } catch {
    return now;
  }
}

/**
 * Calculates the true great-circle Qibla bearing (degrees clockwise from North, 0..359)
 * from the given mosque coordinates toward the Ka'bah in Makkah (21.4225° N, 39.8262° E).
 */
export function calculateQiblaBearing(latitude: number, longitude: number): number {
  const kaabaLat = (21.422487 * Math.PI) / 180;
  const kaabaLng = (39.826206 * Math.PI) / 180;
  const lat = (latitude * Math.PI) / 180;
  const lng = (longitude * Math.PI) / 180;
  const dLng = kaabaLng - lng;

  const y = Math.sin(dLng);
  const x = Math.cos(lat) * Math.tan(kaabaLat) - Math.sin(lat) * Math.cos(dLng);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return Math.round(((deg % 360) + 360) % 360);
}

export function formatCompassDirection(degrees: number): string {
  const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  const idx = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export interface SacredTimes {
  imsak: string;
  ishraq: string;
  zawal: string;
  islamicMidnight: string;
  lastThirdNight: string;
  fastingDuration: string;
}

/**
 * Computes classical Islamic devotional timings from today's schedule and tomorrow's Fajr.
 */
export function computeSacredTimes(
  today: { fajr: string; shuruq: string; dhuhr: string; maghrib: string },
  tomorrowFajr?: string | null,
  imsakMinutesBeforeFajr = 10
): SacredTimes {
  const fajrMin = parseMinutes(today.fajr);
  const maghribMin = parseMinutes(today.maghrib);
  const nextFajrMin = parseMinutes(tomorrowFajr || today.fajr) + 1440;
  const nightDuration = Math.max(60, nextFajrMin - maghribMin);

  const fastMins = Math.max(0, maghribMin - fajrMin);
  const fastH = Math.floor(fastMins / 60);
  const fastM = fastMins % 60;
  const safeImsak = Math.max(0, Math.min(60, imsakMinutesBeforeFajr));

  return {
    imsak: addMinutes(today.fajr, -safeImsak),
    ishraq: addMinutes(today.shuruq, 15),
    zawal: addMinutes(today.dhuhr, -10),
    islamicMidnight: addMinutes(today.maghrib, Math.round(nightDuration / 2)),
    lastThirdNight: addMinutes(today.maghrib, Math.round((nightDuration * 2) / 3)),
    fastingDuration: `${fastH}h ${String(fastM).padStart(2, "0")}m`,
  };
}

export interface SolarArcState {
  isDaytime: boolean;
  arcProgress: number;
  phaseLabel: string;
}

export function computeSolarProgress(
  now: Date,
  shuruq: string,
  maghrib: string
): SolarArcState {
  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const riseMin = parseMinutes(shuruq);
  const setMin = parseMinutes(maghrib);

  if (nowMin >= riseMin && nowMin <= setMin) {
    const progress = Math.max(0, Math.min(1, (nowMin - riseMin) / Math.max(1, setMin - riseMin)));
    let phaseLabel = "MORNING LIGHT";
    if (progress > 0.38 && progress < 0.62) phaseLabel = "SOLAR ZENITH";
    else if (progress >= 0.62 && progress < 0.85) phaseLabel = "AFTERNOON";
    else if (progress >= 0.85) phaseLabel = "GOLDEN DUSK";
    return { isDaytime: true, arcProgress: progress, phaseLabel };
  }

  const nightTotal = 1440 - setMin + riseMin;
  const elapsedNight = nowMin > setMin ? nowMin - setMin : 1440 - setMin + nowMin;
  const progress = Math.max(0, Math.min(1, elapsedNight / Math.max(1, nightTotal)));
  let phaseLabel = "EVENING NIGHT";
  if (progress >= 0.65) phaseLabel = "TAHAJJUD · LAST THIRD";
  else if (progress >= 0.45) phaseLabel = "DEEP NIGHT";
  return { isDaytime: false, arcProgress: progress, phaseLabel };
}

export type EidType = "fitr" | "adha";

/**
 * Detects whether the adjusted Umm al-Qura Hijri date falls on Eid al-Fitr (1 Shawwal)
 * or Eid al-Adha (10 Dhul Hijjah).
 */
export function detectEidDay(zonedNow: Date, hijriAdjustDays = 0): EidType | null {
  try {
    const adjusted = applyHijriAdjust(zonedNow, hijriAdjustDays);
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      month: "numeric",
      day: "numeric",
    }).formatToParts(adjusted);
    const month = parseInt(parts.find((p) => p.type === "month")?.value ?? "0", 10);
    const day = parseInt(parts.find((p) => p.type === "day")?.value ?? "0", 10);
    if (month === 10 && day === 1) return "fitr";
    if (month === 12 && day === 10) return "adha";
    return null;
  } catch {
    return null;
  }
}

export interface UpcomingEidCountdown {
  type: EidType;
  label: string;
  daysUntil: number;
}

/**
 * Surfaces an upcoming Eid al-Fitr (last 7 days of Ramadan: 24–30 Ramadan)
 * or Eid al-Adha (3–9 Dhul Hijjah) countdown one week prior (SRS FR-6.2).
 */
export function getUpcomingEidCountdown(
  zonedNow: Date,
  hijriAdjustDays = 0
): UpcomingEidCountdown | null {
  try {
    const adjusted = applyHijriAdjust(zonedNow, hijriAdjustDays);
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      month: "numeric",
      day: "numeric",
    }).formatToParts(adjusted);
    const month = parseInt(parts.find((p) => p.type === "month")?.value ?? "0", 10);
    const day = parseInt(parts.find((p) => p.type === "day")?.value ?? "0", 10);
    if (month === 9 && day >= 24 && day <= 30) {
      return { type: "fitr", label: "Eid al-Fitr", daysUntil: Math.max(1, 31 - day) };
    }
    if (month === 12 && day >= 3 && day <= 9) {
      return { type: "adha", label: "Eid al-Adha", daysUntil: 10 - day };
    }
    return null;
  } catch {
    return null;
  }
}

export interface EidSession {
  index: number;
  label: string;
  time: string;
  imam?: string;
  location?: string;
}

export interface NextEidSessionState {
  next: (EidSession & { secondsUntil: number }) | null;
  completedIndexes: number[];
  allCompleted: boolean;
}

/**
 * Determines which Eid Jama'ah session is next, how many seconds remain until it begins,
 * and which earlier sessions have already completed.
 */
export function getNextEidSession(
  sessions: EidSession[],
  zonedNow: Date
): NextEidSessionState {
  const valid = sessions
    .map((s) => ({ session: s, sec: timeToSeconds(s.time) }))
    .filter((entry) => entry.sec >= 0)
    .sort((a, b) => a.sec - b.sec);

  if (valid.length === 0) {
    return { next: null, completedIndexes: [], allCompleted: false };
  }

  const nowSec = zonedNow.getHours() * 3600 + zonedNow.getMinutes() * 60 + zonedNow.getSeconds();
  const completedIndexes: number[] = [];

  for (const entry of valid) {
    if (entry.sec > nowSec) {
      return {
        next: { ...entry.session, secondsUntil: entry.sec - nowSec },
        completedIndexes,
        allCompleted: false,
      };
    }
    completedIndexes.push(entry.session.index);
  }

  return {
    next: null,
    completedIndexes,
    allCompleted: true,
  };
}

// ── Linear Media Announcement Showcase (Photos, Videos & Clear Details) ────────

export type AnnouncementLayout = "split" | "cinema" | "card";
export type AnnouncementAccent = "gold" | "emerald" | "sky" | "amber" | "rose";

export interface AnnouncementDetails {
  category?: string;
  dateLabel?: string;
  location?: string;
  speakerOrContact?: string;
  qrUrl?: string | null;
  layout?: AnnouncementLayout;
  mediaFit?: "contain" | "cover";
  muted?: boolean;
  loop?: boolean;
  showDetails?: boolean;
  accentColor?: AnnouncementAccent;
}

export interface MediaAnnouncementItem {
  id: string;
  title: string;
  subtitle?: string | null;
  type: "TEXT" | "IMAGE" | "VIDEO";
  content?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
  details?: AnnouncementDetails | null;
  orientation?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  durationSec?: number | null;
  sortOrder?: number | null;
}

export interface AnnouncementShowcaseConfig {
  /** Master toggle for full-screen Photo/Video/Text announcement showcase */
  enabled?: boolean;
  /** Exact linear gap (in seconds) where regular prayer board displays between announcements */
  intervalGapSec?: number;
  /** Fallback display duration (in seconds) when an item has no custom durationSec */
  defaultDurationSec?: number;
  /** Automatically pause showcase when next Adhan is within this many minutes */
  pauseBeforeAdhanMins?: number;
  /** Keep live Clock + Next Prayer mini-bar pinned during announcement playback */
  showPrayerMiniBar?: boolean;
  /** Show bottom linear countdown progress bar and slide counter */
  showProgressBar?: boolean;
  /** Allow video audio when an announcement is explicitly unmuted */
  allowVideoSound?: boolean;
  /** Default visual layout if an individual announcement does not override it */
  defaultLayout?: AnnouncementLayout;
}

export const DEFAULT_SHOWCASE_CONFIG: Required<AnnouncementShowcaseConfig> = {
  enabled: true,
  intervalGapSec: 90,
  defaultDurationSec: 20,
  pauseBeforeAdhanMins: 5,
  showPrayerMiniBar: true,
  showProgressBar: true,
  allowVideoSound: false,
  defaultLayout: "split",
};

export interface LinearMediaShowcaseState<T extends { durationSec?: number | null } = MediaAnnouncementItem> {
  /** Currently active announcement, or null when in the linear prayer-board gap */
  active: T | null;
  /** 0-based index of the active announcement (-1 when in gap) */
  activeIndex: number;
  /** Next announcement queued to play */
  nextItem: T | null;
  /** 0-based index of the next announcement */
  nextIndex: number;
  /** Seconds elapsed in current showcase slide (0 when in gap) */
  secondsElapsed: number;
  /** Seconds remaining in current showcase slide (0 when in gap) */
  secondsRemaining: number;
  /** Duration of the active slide in seconds (0 when in gap) */
  durationSec: number;
  /** Percentage completion (0..100) of the active slide */
  progressPct: number;
  /** Seconds until the next announcement begins (0 while showing) */
  secondsUntilNext: number;
  /** Total announcements in the linear rotation */
  totalItems: number;
  /** Total cycle length in seconds across all gaps + slides */
  cycleSeconds: number;
  /** True when paused automatically because Adhan is approaching */
  pausedForPrayer: boolean;
}

/**
 * Deterministic linear interval scheduler for Photo, Video & Text announcements.
 * Every TV in the mosque calculates the exact same slot from `nowEpochSec`,
 * maintaining uniform linear interval gaps between items:
 *   [Gap G] -> [Item 0 for d0] -> [Gap G] -> [Item 1 for d1] -> ... -> repeat.
 */
export function computeLinearMediaShowcase<T extends { durationSec?: number | null }>(
  items: T[],
  nowEpochSec: number,
  config: AnnouncementShowcaseConfig = {},
  secondsUntilNextAdhan?: number | null
): LinearMediaShowcaseState<T> {
  const merged = { ...DEFAULT_SHOWCASE_CONFIG, ...config };

  if (!merged.enabled || items.length === 0 || nowEpochSec <= 0) {
    return {
      active: null,
      activeIndex: -1,
      nextItem: items[0] ?? null,
      nextIndex: items.length > 0 ? 0 : -1,
      secondsElapsed: 0,
      secondsRemaining: 0,
      durationSec: 0,
      progressPct: 0,
      secondsUntilNext: 0,
      totalItems: items.length,
      cycleSeconds: 0,
      pausedForPrayer: false,
    };
  }

  const pauseThresholdSec = Math.max(0, merged.pauseBeforeAdhanMins) * 60;
  if (
    typeof secondsUntilNextAdhan === "number" &&
    secondsUntilNextAdhan >= 0 &&
    pauseThresholdSec > 0 &&
    secondsUntilNextAdhan <= pauseThresholdSec
  ) {
    return {
      active: null,
      activeIndex: -1,
      nextItem: items[0],
      nextIndex: 0,
      secondsElapsed: 0,
      secondsRemaining: 0,
      durationSec: 0,
      progressPct: 0,
      secondsUntilNext: 0,
      totalItems: items.length,
      cycleSeconds: 0,
      pausedForPrayer: true,
    };
  }

  const gapSec = Math.max(0, Math.round(merged.intervalGapSec));
  const fallbackDur = Math.max(5, Math.round(merged.defaultDurationSec));
  const durations = items.map((item) => {
    const raw = typeof item.durationSec === "number" && Number.isFinite(item.durationSec)
      ? Math.round(item.durationSec)
      : fallbackDur;
    return Math.max(5, Math.min(300, raw));
  });

  const cycleSeconds = durations.reduce((acc, d) => acc + gapSec + d, 0);
  if (cycleSeconds <= 0) {
    return {
      active: null,
      activeIndex: -1,
      nextItem: null,
      nextIndex: -1,
      secondsElapsed: 0,
      secondsRemaining: 0,
      durationSec: 0,
      progressPct: 0,
      secondsUntilNext: 0,
      totalItems: items.length,
      cycleSeconds: 0,
      pausedForPrayer: false,
    };
  }

  let cursor = ((Math.floor(nowEpochSec) % cycleSeconds) + cycleSeconds) % cycleSeconds;

  for (let i = 0; i < items.length; i++) {
    const dur = durations[i];
    const slotLen = gapSec + dur;
    if (cursor < gapSec) {
      return {
        active: null,
        activeIndex: -1,
        nextItem: items[i],
        nextIndex: i,
        secondsElapsed: 0,
        secondsRemaining: 0,
        durationSec: 0,
        progressPct: 0,
        secondsUntilNext: gapSec - cursor,
        totalItems: items.length,
        cycleSeconds,
        pausedForPrayer: false,
      };
    }
    if (cursor < slotLen) {
      const elapsed = cursor - gapSec;
      const remaining = dur - elapsed;
      const nextIdx = (i + 1) % items.length;
      return {
        active: items[i],
        activeIndex: i,
        nextItem: items[nextIdx],
        nextIndex: nextIdx,
        secondsElapsed: elapsed,
        secondsRemaining: remaining,
        durationSec: dur,
        progressPct: Math.min(100, Math.max(0, (elapsed / dur) * 100)),
        secondsUntilNext: 0,
        totalItems: items.length,
        cycleSeconds,
        pausedForPrayer: false,
      };
    }
    cursor -= slotLen;
  }

  return {
    active: null,
    activeIndex: -1,
    nextItem: items[0],
    nextIndex: 0,
    secondsElapsed: 0,
    secondsRemaining: 0,
    durationSec: 0,
    progressPct: 0,
    secondsUntilNext: gapSec,
    totalItems: items.length,
    cycleSeconds,
    pausedForPrayer: false,
  };
}

/**
 * Extracts a safe YouTube privacy-enhanced embed URL from watch, short, share, or embed links.
 * Returns null for non-YouTube URLs (such as direct MP4/WebM videos).
 */
export function parseYouTubeEmbedUrl(
  rawUrl?: string | null,
  opts: { muted?: boolean; loop?: boolean } = {}
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube(?:-nocookie)?\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match?.[1]) {
      const videoId = match[1];
      const muted = opts.muted !== false ? "1" : "0";
      const loopParams = opts.loop !== false ? `&loop=1&playlist=${videoId}` : "";
      return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=${muted}${loopParams}&controls=0&rel=0&modestbranding=1&playsinline=1`;
    }
  }
  return null;
}

/**
 * Validates and normalizes safe media URLs (http/https or safe local relative paths).
 */
export function resolveSafeMediaUrl(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (/^https?:\/\/.+/.test(trimmed)) return trimmed;
  if (/^\/[a-zA-Z0-9._/-]+$/.test(trimmed)) return trimmed;
  return "";
}

export interface NoticeMedia {
  kind: "youtube" | "video" | "image" | "none";
  src: string;
}

/**
 * What to show with an announcement. Falls back to its picture, and then to its text alone, when
 * a file cannot be shown (`failed`) or needs the internet, as YouTube does.
 */
export function resolveNoticeMedia(
  item: Pick<MediaAnnouncementItem, "imageUrl" | "videoUrl"> & { type: string },
  { offline = false, failed = [] }: { offline?: boolean; failed?: string[] }
): NoticeMedia {
  const usable = (url?: string | null) => {
    const safe = resolveSafeMediaUrl(url);
    return failed.includes(safe) ? "" : safe;
  };
  const video = item.type === "VIDEO" ? usable(item.videoUrl) : "";
  if (video && !parseYouTubeEmbedUrl(video)) return { kind: "video", src: video };
  if (video && !offline) return { kind: "youtube", src: video };
  const image = item.type === "TEXT" ? "" : usable(item.imageUrl);
  return image ? { kind: "image", src: image } : { kind: "none", src: "" };
}

/**
 * Formats a duration in seconds as a concise human-readable badge (e.g. "45s", "2m", "2m 30s").
 */
export function formatDurationShort(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

/**
 * Calculates great-circle distance in kilometers between two GPS coordinates using Haversine formula.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Formats distance in kilometers cleanly (e.g. "450 m", "2.4 km", "145 km").
 */
export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return "";
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m`;
  if (km < 100) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}
