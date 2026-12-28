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

export interface IqamahRule {
  mode?: "delay" | "fixed" | "none";
  value?: number | string;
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
    return addMinutes(adhan, mins);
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
    const mins = typeof rawRule.value === "number" ? rawRule.value : Number(rawRule.value ?? 0);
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
  | "POST_PRAYER_DHIKR";

export interface PrayerPhaseInput {
  key: string;
  label: string;
  adhan: string;
  iqamaTime: string;
  hasIqamah?: boolean;
  athanEnabled?: boolean;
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
  prayerDurations?: Record<string, number>;
  /** Whether to show Post-Prayer Dhikr / Invocations after Black Screen ends */
  invocationsAfterSunnah?: boolean;
  /** Duration in minutes for Post-Prayer Dhikr overlay (default 5) */
  dhikrDurationMins?: number;
}

export interface KioskPhaseResult<T extends PrayerPhaseInput = PrayerPhaseInput> {
  mode: KioskPhaseMode;
  prayer?: T;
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

/**
 * Deterministic Smart Mosque Display State Machine.
 * Transitions smoothly through:
 *   NORMAL → PRE_ADHAN → ADHAN_CALLING → IQAMAH_COUNTDOWN → SILENCE → PRAYER_DARK → POST_PRAYER_DHIKR → NORMAL
 */
export function computeKioskPhase<T extends PrayerPhaseInput>(
  zonedNow: Date,
  prayers: T[],
  cfg: KioskPhaseConfig = {}
): KioskPhaseResult<T> {
  const nowSec = zonedNow.getHours() * 3600 + zonedNow.getMinutes() * 60 + zonedNow.getSeconds();
  const preAdhanSec = Math.max(0, cfg.preAdhanMins ?? 10) * 60;
  const athanDurSec = Math.max(0, cfg.athanDurationMins ?? 3) * 60;
  const silenceSec = Math.max(5, cfg.silenceDisplaySecs ?? 15);
  const iqamaCountdownEnabled = cfg.iqamaCountdownEnabled !== false;
  const blackScreenEnabled = cfg.blackScreenEnabled !== false;
  const dhikrEnabled = Boolean(cfg.invocationsAfterSunnah);
  const dhikrSec = Math.max(1, cfg.dhikrDurationMins ?? 5) * 60;

  for (const prayer of prayers) {
    const adhanSec = timeToSeconds(prayer.adhan);
    if (adhanSec < 0) continue;

    const iqamaRawSec = timeToSeconds(prayer.iqamaTime);
    const iqamaSec =
      prayer.hasIqamah !== false && iqamaRawSec >= adhanSec ? iqamaRawSec : adhanSec;

    const prayerDurMins =
      cfg.prayerDurations?.[prayer.key] ?? DEFAULT_PRAYER_DURATIONS[prayer.key] ?? 12;
    const prayerDurSec = Math.max(0, prayerDurMins) * 60;

    const athanEnabledForPrayer = prayer.athanEnabled !== false && athanDurSec > 0;
    // Cap Adhan calling end so it never runs past Iqamah when Iqamah > Adhan
    const athanEndSec =
      iqamaSec > adhanSec
        ? Math.min(adhanSec + athanDurSec, iqamaSec)
        : adhanSec + athanDurSec;

    const silenceStartSec = iqamaSec;
    const silenceEndSec = silenceStartSec + silenceSec;
    const blackEndSec = silenceEndSec + prayerDurSec;
    const dhikrEndSec = blackEndSec + dhikrSec;

    // 1. Post-Prayer Dhikr (after prayer ends)
    if (dhikrEnabled && prayerDurSec > 0 && nowSec >= blackEndSec && nowSec < dhikrEndSec) {
      return { mode: "POST_PRAYER_DHIKR", prayer, secondsRemaining: dhikrEndSec - nowSec };
    }

    // 2. Prayer Dark / Black Screen
    if (blackScreenEnabled && prayerDurSec > 0 && nowSec >= silenceEndSec && nowSec < blackEndSec) {
      return { mode: "PRAYER_DARK", prayer, secondsRemaining: blackEndSec - nowSec };
    }

    // 3. Silence Your Phone Signal at Iqamah
    if (nowSec >= silenceStartSec && nowSec < silenceEndSec) {
      return { mode: "SILENCE", prayer, secondsRemaining: silenceEndSec - nowSec };
    }

    // 4. Adhan Calling window (right when Adhan starts)
    if (athanEnabledForPrayer && nowSec >= adhanSec && nowSec < athanEndSec) {
      return {
        mode: "ADHAN_CALLING",
        prayer,
        secondsRemaining: athanEndSec - nowSec,
        secondsUntilIqamah: Math.max(0, iqamaSec - nowSec),
      };
    }

    // 5. Iqamah Countdown (after Adhan calling finishes, until Iqamah)
    if (
      iqamaCountdownEnabled &&
      iqamaSec > adhanSec &&
      nowSec >= adhanSec &&
      nowSec < iqamaSec
    ) {
      return {
        mode: "IQAMAH_COUNTDOWN",
        prayer,
        secondsUntilIqamah: iqamaSec - nowSec,
        secondsRemaining: iqamaSec - nowSec,
      };
    }

    // 6. Pre-Adhan Approaching Beacon
    if (preAdhanSec > 0 && nowSec >= adhanSec - preAdhanSec && nowSec < adhanSec) {
      return { mode: "PRE_ADHAN", prayer, secondsRemaining: adhanSec - nowSec };
    }
  }

  return { mode: "NORMAL" };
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
