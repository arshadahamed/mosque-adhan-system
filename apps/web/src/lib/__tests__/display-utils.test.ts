import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it, expect, vi } from "vitest";
import {
  addMinutes,
  applyAdhanOffset,
  formatCountdown,
  iqamahDigits,
  getNextPrayer,
  rollFajrToTomorrow,
  applyHijriAdjust,
  computeIqamah,
  resolveIqamahDetail,
  computeKioskPhase,
  mosquePhase,
  getZonedWallDate,
  calculateQiblaBearing,
  formatCompassDirection,
  computeSacredTimes,
  computeSolarProgress,
  detectEidDay,
  isRamadanDay,
  getUpcomingEidCountdown,
  computeLinearMediaShowcase,
  parseYouTubeEmbedUrl,
  resolveNoticeMedia,
  resolveSafeMediaUrl,
  formatDurationShort,
  calculateDistanceKm,
  formatDistance,
} from "@/lib/display-utils";
import { LOTTIE_ICON_NAMES, getWeatherLottieIcon } from "@/lib/lottie-icons";
import { SUPPORTED_LOCALES, TRANSLATIONS, isRtlLocale } from "@/lib/i18n";

describe("addMinutes", () => {
  it("adds minutes within the same hour", () => {
    expect(addMinutes("05:30", 20)).toBe("05:50");
  });

  it("rolls over to next hour", () => {
    expect(addMinutes("05:45", 20)).toBe("06:05");
  });

  it("wraps past midnight", () => {
    expect(addMinutes("23:50", 20)).toBe("00:10");
  });

  it("handles zero offset", () => {
    expect(addMinutes("12:30", 0)).toBe("12:30");
  });
});

describe("formatCountdown", () => {
  it("formats seconds into HH:MM:SS", () => {
    expect(formatCountdown(3661)).toBe("01:01:01");
  });

  it("pads single digits", () => {
    expect(formatCountdown(65)).toBe("00:01:05");
  });

  it("handles zero", () => {
    expect(formatCountdown(0)).toBe("00:00:00");
  });
});

describe("iqamahDigits", () => {
  const shown = (seconds: number) => iqamahDigits(seconds).map((p) => `${p.digits} ${p.unit}`);

  it("shows minutes and seconds until the last minute", () => {
    expect(shown(872)).toEqual(["14 min", "32 sec"]);
    expect(shown(65)).toEqual(["01 min", "05 sec"]);
    expect(shown(60)).toEqual(["01 min", "00 sec"]);
  });

  it("shows only the seconds in the last minute, so they can be larger", () => {
    expect(shown(59)).toEqual(["59 sec"]);
    expect(shown(9)).toEqual(["9 sec"]);
    expect(shown(-2)).toEqual(["0 sec"]);
  });

  it("stays in minutes when the wait is over an hour", () => {
    expect(shown(6000)).toEqual(["100 min", "00 sec"]);
  });
});

describe("getNextPrayer", () => {
  const prayers = [
    { key: "fajr",    label: "Fajr",    adhan: "04:29" },
    { key: "dhuhr",   label: "Dhuhr",   adhan: "12:12" },
    { key: "asr",     label: "Asr",     adhan: "15:40" },
    { key: "maghrib", label: "Maghrib", adhan: "18:29" },
    { key: "isha",    label: "Isha",    adhan: "19:45" },
  ];
  const tomorrow = { fajr: "04:30" };

  it("returns the first upcoming prayer", () => {
    const now = new Date(2026, 0, 1, 10, 0, 0); // 10:00:00 AM
    const result = getNextPrayer(prayers, now, tomorrow);
    expect(result?.key).toBe("dhuhr");
    // 12:12 = 12*3600+12*60 = 43920s, 10:00 = 36000s → diff = 7920
    expect(result?.secondsUntil).toBe(7920);
  });

  it("returns tomorrow fajr when all prayers have passed", () => {
    const now = new Date(2026, 0, 1, 22, 0, 0); // 10:00 PM
    const result = getNextPrayer(prayers, now, tomorrow);
    expect(result?.key).toBe("fajr");
    // now = 22*3600 = 79200s, midnight = 86400s, fajr = 4*3600+30*60 = 16200s
    // until midnight = 86400 - 79200 = 7200, + fajr = 23400
    expect(result?.secondsUntil).toBe(23400);
  });

  it("returns null when all prayers passed and no tomorrow", () => {
    const now = new Date(2026, 0, 1, 22, 0, 0);
    expect(getNextPrayer(prayers, now, null)).toBeNull();
  });
});

describe("rollFajrToTomorrow", () => {
  const prayers = [
    { key: "fajr", label: "Fajr", adhan: "02:54", iqamaTime: "03:00", iqamaTag: "+6m", hasIqamah: true },
    { key: "isha", label: "Isha", adhan: "19:17", iqamaTime: "19:19", iqamaTag: "+2m", hasIqamah: true },
  ];
  const tomorrow = { fajr: "04:57" };

  it("shows tomorrow's adhan and iqamah once Isha has passed", () => {
    const next = getNextPrayer(prayers, new Date(2026, 11, 28, 23, 58, 0), tomorrow);
    expect(next?.isTomorrow).toBe(true);
    const fajr = rollFajrToTomorrow(prayers, next, tomorrow.fajr, true, 6)[0];
    expect(fajr.adhan).toBe("04:57");
    expect(fajr.iqamaTime).toBe("05:03");
  });

  it("keeps today's times while a prayer is still due today", () => {
    const next = getNextPrayer(prayers, new Date(2026, 11, 28, 1, 0, 0), tomorrow);
    expect(next?.isTomorrow).toBe(false);
    expect(rollFajrToTomorrow(prayers, next, tomorrow.fajr, true, 6)).toEqual(prayers);
  });
});

describe("applyHijriAdjust", () => {
  it("returns the same date for adjustment 0", () => {
    const d = new Date("2026-01-15T12:00:00Z");
    expect(applyHijriAdjust(d, 0).getTime()).toBe(d.getTime());
  });

  it("adds +1 day for adjustment +1", () => {
    const d = new Date("2026-01-15T12:00:00Z");
    const result = applyHijriAdjust(d, 1);
    expect(result.getTime()).toBe(d.getTime() + 86_400_000);
  });

  it("subtracts 2 days for adjustment -2", () => {
    const d = new Date("2026-01-15T12:00:00Z");
    const result = applyHijriAdjust(d, -2);
    expect(result.getTime()).toBe(d.getTime() - 2 * 86_400_000);
  });
});

describe("computeIqamah", () => {
  it("computes delay mode accurately", () => {
    expect(computeIqamah("05:10", { mode: "delay", value: 15 })).toBe("05:25");
  });

  it("returns fixed time string for fixed mode", () => {
    expect(computeIqamah("12:15", { mode: "fixed", value: "13:00" })).toBe("13:00");
  });

  it("returns null for none mode", () => {
    expect(computeIqamah("12:15", { mode: "none" })).toBeNull();
  });

  it("rounds up to the next 5 or 10 minutes, never down", () => {
    const rule = (value: number, roundTo: number) => ({ mode: "delay" as const, value, roundTo });
    expect(computeIqamah("12:17", rule(15, 5))).toBe("12:35");
    expect(computeIqamah("12:15", rule(15, 5))).toBe("12:30");
    expect(computeIqamah("12:17", rule(15, 10))).toBe("12:40");
    expect(computeIqamah("12:50", rule(8, 10))).toBe("13:00");
    expect(computeIqamah("23:48", rule(10, 5))).toBe("00:00");
  });
});

describe("getZonedWallDate", () => {
  it("projects UTC instant into Asia/Colombo (+05:30) wall-clock fields", () => {
    const utcInstant = new Date("2026-06-15T10:00:30Z");
    const zoned = getZonedWallDate(utcInstant, "Asia/Colombo");
    expect(zoned.getHours()).toBe(15);
    expect(zoned.getMinutes()).toBe(30);
    expect(zoned.getSeconds()).toBe(30);
  });

  it("falls back safely when timezone is missing or invalid", () => {
    const sample = new Date(2026, 5, 15, 14, 20, 10);
    expect(getZonedWallDate(sample, undefined).getTime()).toBe(sample.getTime());
    expect(getZonedWallDate(sample, "Not/A_Zone").getTime()).toBe(sample.getTime());
  });
});

describe("calculateQiblaBearing & formatCompassDirection", () => {
  it("computes WNW (~295°) from Colombo toward Makkah", () => {
    const deg = calculateQiblaBearing(6.9271, 79.8612);
    expect(deg).toBeGreaterThanOrEqual(290);
    expect(deg).toBeLessThanOrEqual(300);
    expect(formatCompassDirection(deg)).toBe("WNW");
  });

  it("computes SE (~119°) from Paris toward Makkah", () => {
    const deg = calculateQiblaBearing(48.8566, 2.3522);
    expect(deg).toBeGreaterThanOrEqual(115);
    expect(deg).toBeLessThanOrEqual(123);
    expect(formatCompassDirection(deg)).toBe("ESE");
  });
});

describe("computeSacredTimes", () => {
  it("derives imsak, ishraq, zawal, islamic midnight, last third of night, and fasting duration", () => {
    const sacred = computeSacredTimes(
      { fajr: "05:00", shuruq: "06:15", dhuhr: "12:15", maghrib: "18:30" },
      "05:00"
    );
    expect(sacred.imsak).toBe("04:50");
    expect(sacred.ishraq).toBe("06:30");
    expect(sacred.zawal).toBe("12:05");
    // Night from 18:30 to next 05:00 = 10h 30m (630m) → half = 315m → 23:45; 2/3 = 420m → 01:30
    expect(sacred.islamicMidnight).toBe("23:45");
    expect(sacred.lastThirdNight).toBe("01:30");
    expect(sacred.fastingDuration).toBe("13h 30m");
  });
});

describe("computeSolarProgress", () => {
  it("detects daytime solar zenith around midday", () => {
    const noon = new Date(2026, 5, 15, 12, 15, 0);
    const state = computeSolarProgress(noon, "06:00", "18:30");
    expect(state.isDaytime).toBe(true);
    expect(state.arcProgress).toBeGreaterThan(0.45);
    expect(state.arcProgress).toBeLessThan(0.55);
    expect(state.phaseLabel).toBe("SOLAR ZENITH");
  });

  it("detects night Tahajjud last third before dawn", () => {
    const preDawn = new Date(2026, 5, 15, 3, 30, 0);
    const state = computeSolarProgress(preDawn, "06:00", "18:30");
    expect(state.isDaytime).toBe(false);
    expect(state.arcProgress).toBeGreaterThan(0.7);
    expect(state.phaseLabel).toBe("TAHAJJUD · LAST THIRD");
  });
});

describe("resolveNoticeMedia", () => {
  const youtube = { type: "VIDEO", videoUrl: "https://youtu.be/dQw4w9WgXcQ", imageUrl: "https://x.test/v.png" };

  it("plays videos and shows pictures as before", () => {
    expect(resolveNoticeMedia(youtube, {}).kind).toBe("youtube");
    expect(resolveNoticeMedia({ type: "VIDEO", videoUrl: "https://x.test/v.mp4" }, {}).kind).toBe("video");
    expect(resolveNoticeMedia({ type: "IMAGE", imageUrl: "https://x.test/a.png" }, {}).kind).toBe("image");
    expect(resolveNoticeMedia({ type: "TEXT", imageUrl: "https://x.test/a.png" }, {}).kind).toBe("none");
  });

  it("falls back to the picture, then to text, when something cannot be played", () => {
    expect(resolveNoticeMedia(youtube, { offline: true })).toEqual({ kind: "image", src: "https://x.test/v.png" });
    expect(resolveNoticeMedia({ ...youtube, imageUrl: null }, { offline: true }).kind).toBe("none");
    const clip = { type: "VIDEO", videoUrl: "https://x.test/v.mp4", imageUrl: "https://x.test/v.png" };
    expect(resolveNoticeMedia(clip, { offline: true }).kind).toBe("video"); // stored on the device
    expect(resolveNoticeMedia(clip, { failed: ["https://x.test/v.mp4"] }).kind).toBe("image");
    expect(resolveNoticeMedia(clip, { failed: ["https://x.test/v.mp4", "https://x.test/v.png"] }).kind).toBe("none");
  });
});

describe("isRamadanDay", () => {
  // Umm al-Qura: 8 February to 8 March 2027
  it("knows the first and last day, with the mosque's adjustment", () => {
    expect(isRamadanDay(new Date(2027, 1, 7, 12))).toBe(false);
    expect(isRamadanDay(new Date(2027, 1, 8, 12))).toBe(true);
    expect(isRamadanDay(new Date(2027, 2, 8, 12))).toBe(true);
    expect(isRamadanDay(new Date(2027, 2, 9, 12))).toBe(false);
    expect(isRamadanDay(new Date(2027, 1, 7, 12), 1)).toBe(true);
  });

  it("does not mistake September for Ramadan", () => {
    expect(isRamadanDay(new Date(2027, 8, 15, 12))).toBe(false);
  });
});

describe("applyAdhanOffset & resolveIqamahDetail", () => {
  it("labels a rounded iqamah with the real wait", () => {
    expect(resolveIqamahDetail("12:17", true, { mode: "delay", value: 15, roundTo: 5 })).toEqual({
      iqamaTime: "12:35", iqamaTag: "+18m", hasIqamah: true,
    });
  });

  it("applies positive and negative manual Adhan offsets accurately", () => {
    expect(applyAdhanOffset("18:20", 2)).toBe("18:22");
    expect(applyAdhanOffset("05:02", -5)).toBe("04:57");
    expect(applyAdhanOffset("12:15", 0)).toBe("12:15");
  });

  it("resolves legacy numeric delay, structured delay, fixed time, and disabled modes", () => {
    expect(resolveIqamahDetail("12:15", true, 15)).toEqual({
      iqamaTime: "12:30",
      iqamaTag: "+15m",
      hasIqamah: true,
    });
    expect(resolveIqamahDetail("12:15", true, { mode: "fixed", value: "13:15" })).toEqual({
      iqamaTime: "13:15",
      iqamaTag: "FIXED",
      hasIqamah: true,
    });
    expect(resolveIqamahDetail("12:15", true, { mode: "none" })).toEqual({
      iqamaTime: "12:15",
      iqamaTag: "",
      hasIqamah: false,
    });
    expect(resolveIqamahDetail("12:15", false, 15).hasIqamah).toBe(false);
  });
});

describe("computeKioskPhase full lifecycle (Adhan → Iqamah → Silence → Black Screen → Dhikr)", () => {
  const samplePrayers = [
    { key: "dhuhr", label: "DHUHR", adhan: "12:15", iqamaTime: "12:30", hasIqamah: true, athanEnabled: true },
  ];
  const cfg = {
    preAdhanMins: 10,
    athanDurationMins: 3,
    iqamaCountdownEnabled: true,
    silenceDisplaySecs: 15,
    blackScreenEnabled: true,
    prayerDurations: { dhuhr: 12 },
    invocationsAfterSunnah: true,
    dhikrDurationMins: 5,
  };

  it("triggers PRE_ADHAN 10 minutes before Adhan", () => {
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 8, 0), samplePrayers, cfg);
    expect(res.mode).toBe("PRE_ADHAN");
    expect(res.prayer?.key).toBe("dhuhr");
  });

  it("triggers ADHAN_CALLING during the configured athanDurationMins window", () => {
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 16, 0), samplePrayers, cfg);
    expect(res.mode).toBe("ADHAN_CALLING");
    expect(res.secondsRemaining).toBe(120);
  });

  it("skips ADHAN_CALLING when prayer athanEnabled is false and goes to IQAMAH_COUNTDOWN", () => {
    const muted = [{ ...samplePrayers[0], athanEnabled: false }];
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 16, 0), muted, cfg);
    expect(res.mode).toBe("IQAMAH_COUNTDOWN");
  });

  it("triggers IQAMAH_COUNTDOWN after Adhan finishes until Iqamah", () => {
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 20, 0), samplePrayers, cfg);
    expect(res.mode).toBe("IQAMAH_COUNTDOWN");
    expect(res.secondsUntilIqamah).toBe(600);
  });

  it("respects iqamaCountdownEnabled=false by staying NORMAL between Adhan and Iqamah", () => {
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 20, 0), samplePrayers, {
      ...cfg,
      iqamaCountdownEnabled: false,
    });
    expect(res.mode).toBe("NORMAL");
  });

  it("triggers SILENCE for configured silenceDisplaySecs at Iqamah time", () => {
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 30, 10), samplePrayers, cfg);
    expect(res.mode).toBe("SILENCE");
    expect(res.secondsRemaining).toBe(5);
  });

  it("triggers PRAYER_DARK (Black Screen) right after Silence ends for configured prayer duration", () => {
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 35, 0), samplePrayers, cfg);
    expect(res.mode).toBe("PRAYER_DARK");
  });

  it("respects blackScreenEnabled=false by skipping PRAYER_DARK", () => {
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 35, 0), samplePrayers, {
      ...cfg,
      blackScreenEnabled: false,
    });
    expect(res.mode).toBe("NORMAL");
  });

  it("triggers POST_PRAYER_DHIKR after Black Screen finishes when invocationsAfterSunnah is enabled", () => {
    // Iqamah 12:30 + 15s silence + 12m prayer = 12:42:15 → at 12:44:00 we are in Dhikr!
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 44, 0), samplePrayers, cfg);
    expect(res.mode).toBe("POST_PRAYER_DHIKR");
  });

  it("returns NORMAL after Post-Prayer Dhikr finishes", () => {
    const res = computeKioskPhase(new Date(2026, 5, 15, 12, 50, 0), samplePrayers, cfg);
    expect(res.mode).toBe("NORMAL");
  });

  it("still shows the adhan when a prayer has no iqamah, and only then the prayer", () => {
    const noIqamah = [{ ...samplePrayers[0], iqamaTime: "12:15", hasIqamah: false }];
    const at = (m: number, s: number) => computeKioskPhase(new Date(2026, 5, 15, 12, m, s), noIqamah, cfg).mode;
    expect(at(15, 0)).toBe("ADHAN_CALLING");
    expect(at(17, 59)).toBe("ADHAN_CALLING");
    expect(at(18, 0)).toBe("SILENCE");
    expect(at(18, 15)).toBe("PRAYER_DARK");
  });

  it("counts down to an iqamah just after midnight, on both sides of it", () => {
    const isha = [{ key: "isha", label: "Isha", adhan: "23:50", iqamaTime: "00:05", hasIqamah: true }];
    const at = (h: number, m: number, s = 0) => computeKioskPhase(new Date(2026, 5, 15, h, m, s), isha, cfg);
    expect(at(23, 51).mode).toBe("ADHAN_CALLING");
    expect(at(23, 56)).toMatchObject({ mode: "IQAMAH_COUNTDOWN", secondsUntilIqamah: 540 });
    expect(at(0, 2)).toMatchObject({ mode: "IQAMAH_COUNTDOWN", secondsUntilIqamah: 180 });
    expect(at(0, 5, 10).mode).toBe("SILENCE");
    expect(at(0, 10).mode).toBe("PRAYER_DARK");
  });
});

describe("mosquePhase (the screens follow the mosque's saved settings)", () => {
  const prayers = [
    { key: "dhuhr", label: "Dhuhr", adhan: "12:15", iqamaTime: "12:30", hasIqamah: true },
    { key: "asr", label: "Asr", adhan: "15:40", iqamaTime: "15:55", hasIqamah: true },
  ];
  const tuesday = (h: number, m: number, s = 0) => new Date(2026, 11, 29, h, m, s);
  const friday = (h: number, m: number, s = 0) => new Date(2027, 0, 1, h, m, s);

  it("keeps the adhan screen up for the saved length, then starts the countdown", () => {
    const config = { athan: { duration: 4.5 } };
    expect(mosquePhase(tuesday(12, 19, 29), prayers, config).mode).toBe("ADHAN_CALLING");
    expect(mosquePhase(tuesday(12, 19, 30), prayers, config)).toMatchObject({
      mode: "IQAMAH_COUNTDOWN",
      secondsUntilIqamah: 630,
    });
  });

  it("uses 3 minutes when no length was saved", () => {
    expect(mosquePhase(tuesday(12, 17, 59), prayers, undefined).mode).toBe("ADHAN_CALLING");
    expect(mosquePhase(tuesday(12, 18), prayers, undefined).mode).toBe("IQAMAH_COUNTDOWN");
  });

  it("works for a new mosque that has saved nothing yet", () => {
    expect(mosquePhase(tuesday(12, 18), prayers, null).mode).toBe("IQAMAH_COUNTDOWN");
    const empty = { athan: null, iqama: null, jumua: null, durations: null, display: null, content: null };
    expect(mosquePhase(tuesday(12, 18), prayers, empty).mode).toBe("IQAMAH_COUNTDOWN");
  });

  it("starts the countdown at the adhan for a prayer whose adhan screen is off", () => {
    const config = { athan: { duration: 4, dhuhrEnabled: false } };
    expect(mosquePhase(tuesday(12, 15), prayers, config).mode).toBe("IQAMAH_COUNTDOWN");
    expect(mosquePhase(tuesday(15, 40), prayers, config).mode).toBe("ADHAN_CALLING");
  });

  it("goes back to the board after the adhan when the countdown is off", () => {
    const config = { iqama: { countdown: false } };
    expect(mosquePhase(tuesday(12, 20), prayers, config).mode).toBe("NORMAL");
    expect(mosquePhase(tuesday(12, 30, 5), prayers, config).mode).toBe("SILENCE");
  });

  it("shows only the adhan of Dhuhr on a Friday with Jumu'ah", () => {
    const withDhikr = { content: { invocationsAfterSunnah: true } };
    expect(mosquePhase(friday(12, 16), prayers, withDhikr).mode).toBe("ADHAN_CALLING");
    expect(mosquePhase(friday(12, 20), prayers, withDhikr).mode).toBe("NORMAL");
    expect(mosquePhase(friday(12, 30, 5), prayers, withDhikr).mode).toBe("NORMAL");
    expect(mosquePhase(friday(12, 35), prayers, withDhikr).mode).toBe("NORMAL");
    expect(mosquePhase(friday(12, 45), prayers, withDhikr).mode).toBe("NORMAL");
    expect(mosquePhase(tuesday(12, 35), prayers, withDhikr).mode).toBe("PRAYER_DARK");
    expect(mosquePhase(friday(15, 45), prayers, {}).mode).toBe("IQAMAH_COUNTDOWN");
    expect(mosquePhase(friday(12, 20), prayers, { jumua: { enabled: false } }).mode).toBe("IQAMAH_COUNTDOWN");
  });

  it("follows the saved silence, dark screen and dhikr settings", () => {
    const config = {
      iqama: { displaySecs: 30 },
      durations: { dhuhr: 10 },
      content: { invocationsAfterSunnah: true, dhikrDurationMins: 2 },
    };
    expect(mosquePhase(tuesday(12, 30, 29), prayers, config).mode).toBe("SILENCE");
    expect(mosquePhase(tuesday(12, 40, 29), prayers, config).mode).toBe("PRAYER_DARK");
    expect(mosquePhase(tuesday(12, 42, 29), prayers, config).mode).toBe("POST_PRAYER_DHIKR");
    expect(mosquePhase(tuesday(12, 42, 30), prayers, config).mode).toBe("NORMAL");
    expect(mosquePhase(tuesday(12, 35), prayers, { display: { blackScreen: false } }).mode).toBe("NORMAL");
  });
});

describe("straightening the rows, between the silent phones and the prayer", () => {
  const prayers = [{ key: "dhuhr", label: "Dhuhr", adhan: "12:15", iqamaTime: "12:30", hasIqamah: true }];
  const at = (m: number, s: number, config = {}) => mosquePhase(new Date(2026, 5, 16, 12, m, s), prayers, config);

  it("shows how for 20 seconds, unless a mosque sets something else", () => {
    expect(at(30, 14).mode).toBe("SILENCE");
    expect(at(30, 15)).toMatchObject({ mode: "ROWS", secondsRemaining: 20 });
    expect(at(30, 34).mode).toBe("ROWS");
    expect(at(30, 35).mode).toBe("PRAYER_DARK");
    expect(at(30, 59, { iqama: { rowsSecs: 45 } }).mode).toBe("ROWS");
    expect(at(31, 0, { iqama: { rowsSecs: 45 } }).mode).toBe("PRAYER_DARK");
  });

  it("can be switched off", () => {
    expect(at(30, 15, { iqama: { rows: false, rowsSecs: 45 } }).mode).toBe("PRAYER_DARK");
  });

  it("does not move the end of the prayer", () => {
    const config = { durations: { dhuhr: 10 }, content: { invocationsAfterSunnah: true } };
    expect(at(40, 14, config).mode).toBe("PRAYER_DARK");
    expect(at(40, 15, config).mode).toBe("POST_PRAYER_DHIKR");
  });

  it("is also shown where the screen stays on during prayer", () => {
    expect(at(30, 20, { display: { blackScreen: false } }).mode).toBe("ROWS");
    expect(at(30, 40, { display: { blackScreen: false } }).mode).toBe("NORMAL");
  });

  it("does without a time that is too short or no number", () => {
    expect(at(30, 30, { iqama: { rowsSecs: 0 } }).mode).toBe("ROWS");
    expect(at(30, 30, { iqama: { rowsSecs: Number.NaN } }).mode).toBe("ROWS");
  });
});

describe("the adhkar after prayer", () => {
  const prayers = [{ key: "isha", label: "Isha", adhan: "23:30", iqamaTime: "23:45", hasIqamah: true }];
  const config = { durations: { isha: 10 }, content: { invocationsAfterSunnah: true, dhikrDurationMins: 6 } };

  it("know how far they are, so that all screens show the same one", () => {
    const moment = (h: number, m: number, s: number, content = {}) =>
      mosquePhase(new Date(2026, 5, 16, h, m, s), prayers, { ...config, content: { ...config.content, ...content } }).adhkar;
    expect(moment(23, 55, 15)).toEqual({ elapsed: 0, total: 360, clock: "23:55", meaning: true });
    expect(moment(23, 57, 0, { dhikrMeaning: false })).toEqual({ elapsed: 105, total: 360, clock: "23:57", meaning: false });
    expect(moment(0, 0, 30)).toEqual({ elapsed: 315, total: 360, clock: "00:00", meaning: true });
  });

  it("are on where a mosque never chose, as the admin panel shows it", () => {
    const mode = (content?: object) =>
      mosquePhase(new Date(2026, 5, 16, 23, 56), prayers, { durations: { isha: 10 }, content }).mode;
    expect(mode({})).toBe("POST_PRAYER_DHIKR");
    expect(mode({ invocationsAfterSunnah: false })).toBe("NORMAL");
    expect(mode(undefined)).toBe("NORMAL"); // the boards that leave them out
  });
});

describe("Eid days", () => {
  afterEach(() => vi.restoreAllMocks());

  it("knows the day of each Eid, moved by the mosque's own Hijri adjustment", () => {
    expect(detectEidDay(new Date(2027, 2, 9, 8))).toBe("fitr");
    expect(detectEidDay(new Date(2027, 4, 16, 8))).toBe("adha");
    expect(detectEidDay(new Date(2027, 2, 10, 8))).toBeNull();
    expect(detectEidDay(new Date(2027, 2, 10, 8), -1)).toBe("fitr");
  });

  it("finds neither Eid nor Ramadan on a device that has only the usual calendar", async () => {
    const Format = Intl.DateTimeFormat;
    vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (_, options) {
      return new Format("en-US", options);
    });
    vi.resetModules();
    const { detectEidDay, isRamadanDay } = await import("../display-utils");
    expect(detectEidDay(new Date(2026, 9, 1, 12))).toBeNull();
    expect(detectEidDay(new Date(2026, 11, 10, 12))).toBeNull();
    expect(isRamadanDay(new Date(2026, 8, 15, 12))).toBe(false);
  });

  it("surfaces a one-week Eid countdown in the last week of Ramadan and Dhul Hijjah (FR-6.2)", () => {
    // 2026-03-16 is ~27 Ramadan 1447 AH (within 7 days of Eid al-Fitr)
    const lateRamadan = getUpcomingEidCountdown(new Date(2026, 2, 16, 12, 0, 0), 0);
    expect(lateRamadan).not.toBeNull();
    expect(lateRamadan?.type).toBe("fitr");
    expect(lateRamadan?.daysUntil).toBeGreaterThanOrEqual(1);
    expect(lateRamadan?.daysUntil).toBeLessThanOrEqual(7);

    // 2026-05-24 is ~7 Dhul Hijjah 1447 AH (within 7 days of Eid al-Adha)
    const dhulHijjah = getUpcomingEidCountdown(new Date(2026, 4, 24, 12, 0, 0), 0);
    expect(dhulHijjah).not.toBeNull();
    expect(dhulHijjah?.type).toBe("adha");
    expect(dhulHijjah?.daysUntil).toBeGreaterThanOrEqual(1);
    expect(dhulHijjah?.daysUntil).toBeLessThanOrEqual(7);

    // Mid-year date outside Eid countdown windows returns null
    expect(getUpcomingEidCountdown(new Date(2026, 7, 15, 12, 0, 0), 0)).toBeNull();
  });
});

describe("Linear Media Announcement Showcase (computeLinearMediaShowcase)", () => {
  const items = [
    { id: "a1", title: "Photo Poster", durationSec: 20 },
    { id: "a2", title: "Video Message", durationSec: 30 },
    { id: "a3", title: "Text Notice", durationSec: 15 },
  ];

  it("alternates linearly between exact interval gaps and each announcement duration", () => {
    // Cycle = (60 + 20) + (60 + 30) + (60 + 15) = 245s
    const cfg = { enabled: true, intervalGapSec: 60, defaultDurationSec: 20, pauseBeforeAdhanMins: 5 };

    const gap1 = computeLinearMediaShowcase(items, 245 + 15, cfg, 1800);
    expect(gap1.active).toBeNull();
    expect(gap1.nextItem?.id).toBe("a1");
    expect(gap1.secondsUntilNext).toBe(45);
    expect(gap1.cycleSeconds).toBe(245);

    const show1 = computeLinearMediaShowcase(items, 245 + 65, cfg, 1800);
    expect(show1.active?.id).toBe("a1");
    expect(show1.activeIndex).toBe(0);
    expect(show1.secondsElapsed).toBe(5);
    expect(show1.secondsRemaining).toBe(15);
    expect(show1.progressPct).toBe(25);
    expect(show1.nextItem?.id).toBe("a2");

    const gap2 = computeLinearMediaShowcase(items, 245 + 100, cfg, 1800);
    expect(gap2.active).toBeNull();
    expect(gap2.nextItem?.id).toBe("a2");
    expect(gap2.secondsUntilNext).toBe(40);

    const show2 = computeLinearMediaShowcase(items, 245 + 150, cfg, 1800);
    expect(show2.active?.id).toBe("a2");
    expect(show2.activeIndex).toBe(1);
    expect(show2.secondsRemaining).toBe(20);

    const show3 = computeLinearMediaShowcase(items, 245 + 235, cfg, 1800);
    expect(show3.active?.id).toBe("a3");
    expect(show3.activeIndex).toBe(2);
    expect(show3.secondsRemaining).toBe(10);
    expect(show3.nextItem?.id).toBe("a1");
  });

  it("supports zero-gap continuous linear playback", () => {
    const cfg = { enabled: true, intervalGapSec: 0 };
    const s1 = computeLinearMediaShowcase(items, 65 + 10, cfg, 1800);
    expect(s1.active?.id).toBe("a1");
    const s2 = computeLinearMediaShowcase(items, 65 + 25, cfg, 1800);
    expect(s2.active?.id).toBe("a2");
  });

  it("automatically pauses showcase when next Adhan is within pauseBeforeAdhanMins", () => {
    const cfg = { enabled: true, intervalGapSec: 0, pauseBeforeAdhanMins: 5 };
    const paused = computeLinearMediaShowcase(items, 100, cfg, 240);
    expect(paused.active).toBeNull();
    expect(paused.pausedForPrayer).toBe(true);
  });

  it("parses YouTube embed URLs, validates safe media URLs, and formats short durations", () => {
    expect(parseYouTubeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toContain(
      "youtube-nocookie.com/embed/dQw4w9WgXcQ"
    );
    expect(parseYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ?t=12", { muted: false })).toContain(
      "mute=0"
    );
    expect(parseYouTubeEmbedUrl("https://cdn.example.com/video.mp4")).toBeNull();
    expect(resolveSafeMediaUrl("/api/v1/uploads/mosque1/clip.mp4")).toBe(
      "/api/v1/uploads/mosque1/clip.mp4"
    );
    expect(resolveSafeMediaUrl("javascript:alert(1)")).toBe("");
    expect(formatDurationShort(45)).toBe("45s");
    expect(formatDurationShort(120)).toBe("2m");
    expect(formatDurationShort(150)).toBe("2m 30s");
  });
});

describe("3D Lottie Icon Library & Weather Mapper", () => {
  it("ships a self-contained animation and a still for every icon name", () => {
    const dir = join(__dirname, "../../../public/lottie");
    for (const name of LOTTIE_ICON_NAMES) {
      const anim = JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8"));
      expect(anim.nm).toBe(name);
      expect(anim.layers.length).toBeGreaterThan(0);
      expect(anim.assets[0].p).toMatch(/^data:image\/webp;base64,/);
      expect(existsSync(join(dir, `${name}.webp`))).toBe(true);
    }
  });

  it("maps Open-Meteo WMO codes and day/night state to weather icons", () => {
    expect(getWeatherLottieIcon(0, true)).toBe("sun");
    expect(getWeatherLottieIcon(0, false)).toBe("crescent");
    expect(getWeatherLottieIcon(2, true)).toBe("weather-partly");
    expect(getWeatherLottieIcon(2, false)).toBe("weather-cloud");
    expect(getWeatherLottieIcon(45, false)).toBe("weather-cloud");
    expect(getWeatherLottieIcon(63, true)).toBe("weather-rain");
    expect(getWeatherLottieIcon(73, true)).toBe("weather-snow");
    expect(getWeatherLottieIcon(95, false)).toBe("weather-storm");
  });

  it("calculates Haversine GPS distances and formats short/long ranges cleanly", () => {
    // Paris (48.8566, 2.3522) to London (51.5074, -0.1278) ≈ 343.6 km
    const dist = calculateDistanceKm(48.8566, 2.3522, 51.5074, -0.1278);
    expect(dist).toBeGreaterThan(335);
    expect(dist).toBeLessThan(355);
    expect(formatDistance(0.42)).toBe("420 m");
    expect(formatDistance(3.45)).toBe("3.5 km");
    expect(formatDistance(dist)).toBe(`${Math.round(dist)} km`);
  });
});

describe("Multi-language i18n & RTL support (SRS NFR-6)", () => {
  it("provides all 6 required locales (EN/AR/FR/DE/TR/TA) and marks Arabic as RTL", () => {
    expect(SUPPORTED_LOCALES.map((l) => l.code)).toEqual(["en", "ar", "fr", "de", "tr", "ta"]);
    expect(isRtlLocale("ar")).toBe(true);
    expect(isRtlLocale("en")).toBe(false);
    expect(isRtlLocale("fr")).toBe(false);
    for (const l of SUPPORTED_LOCALES) {
      expect(TRANSLATIONS[l.code].fajr.length).toBeGreaterThan(0);
      expect(TRANSLATIONS[l.code].navFindMosques.length).toBeGreaterThan(0);
    }
  });
});
