import { AppError } from "../../middleware/error.js";
import * as repo from "./prayer.repository.js";
import {
  generateYearPrayerSchedule,
  type CalculationMethodId,
  type JuristicMethod,
} from "./prayer-calc.js";
import { applyFixingRulesToDay, type PrayerFixingRules } from "./prayer-fixing.js";
import {
  findMosqueById,
  findMosqueUser,
  getMosqueConfig,
  upsertMosqueConfig,
} from "../mosque/mosque.repository.js";
import type { Prisma } from "@prisma/client";
import { notifyMosque } from "../mosque/sse.js";
import { notifyMosqueSubscribers } from "../engagement/notifications.service.js";

export function getMosqueLocalDate(
  timezone: string,
  offsetDays = 0
): { year: number; month: number; day: number } {
  const base = new Date();
  if (offsetDays !== 0) {
    base.setUTCDate(base.getUTCDate() + offsetDays);
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(base);
  return {
    year: parseInt(parts.find((p) => p.type === "year")!.value, 10),
    month: parseInt(parts.find((p) => p.type === "month")!.value, 10),
    day: parseInt(parts.find((p) => p.type === "day")!.value, 10),
  };
}

async function assertMosqueAccess(userId: string, mosqueId: string, role: string) {
  if (role === "SUPER_ADMIN") return;
  const link = await findMosqueUser(userId, mosqueId);
  if (!link) throw new AppError(403, "FORBIDDEN", "You do not have access to this mosque");
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const PRAYER_FIELDS = ["fajr", "shuruq", "dhuhr", "asr", "maghrib", "isha"] as const;
type PrayerField = (typeof PRAYER_FIELDS)[number];

function validateTime(t: string, field: string) {
  if (!TIME_RE.test(t)) {
    throw new AppError(400, "INVALID_TIME", `Invalid time "${t}" for field ${field} (expected HH:MM)`);
  }
}

function shiftHHMM(hhmm: string, deltaMinutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (((h * 60 + m + deltaMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export async function getToday(mosqueId: string) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

  const { year, month, day } = getMosqueLocalDate(mosque.timezone);

  const result = await repo.findDay(mosqueId, year, month, day);
  if (!result?.days[0]) {
    throw new AppError(404, "NO_SCHEDULE", "No prayer schedule available for today");
  }

  return { date: { year, month, day }, ...result.days[0], scheduleSource: result.source };
}

export async function getScheduleForMonth(mosqueId: string, year: number, month: number) {
  if (month < 1 || month > 12) throw new AppError(400, "INVALID_MONTH", "Month must be 1–12");

  const schedule = await repo.findScheduleWithDays(mosqueId, year);
  if (!schedule) return { year, month, source: "CALENDAR", method: null, days: [] };

  const days = schedule.days.filter((d) => d.month === month);
  return { year, month, source: schedule.source, method: schedule.method, days };
}

export async function listYears(mosqueId: string) {
  return repo.listScheduleYears(mosqueId);
}

export async function uploadSchedule(
  mosqueId: string,
  data: {
    year: number;
    source?: string;
    method?: string;
    days: Array<{
      month: number;
      day: number;
      fajr: string;
      shuruq: string;
      dhuhr: string;
      asr: string;
      maghrib: string;
      isha: string;
    }>;
  },
  requesterId: string,
  requesterRole: string
) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);

  for (const d of data.days) {
    if (d.month < 1 || d.month > 12) throw new AppError(400, "INVALID_MONTH", `Invalid month ${d.month}`);
    if (d.day < 1 || d.day > 31) throw new AppError(400, "INVALID_DAY", `Invalid day ${d.day}`);
    for (const f of PRAYER_FIELDS) validateTime(d[f], f);
  }

  const schedule = await repo.upsertSchedule(
    mosqueId,
    data.year,
    data.source ?? "CALENDAR",
    data.method,
    data.days
  );

  notifyMosque(mosqueId);
  void notifyMosqueSubscribers({
    mosqueId,
    type: "TIMETABLE_UPDATED",
    title: `${mosque.name}: ${data.year} Prayer Timetable Updated`,
    message: `${data.days.length} prayer day(s) published for ${data.year}.`,
    link: `/dashboard/mosques/${mosqueId}/prayer-times`,
    excludeUserId: requesterId,
  });
  return { id: schedule.id, year: schedule.year, source: schedule.source, dayCount: data.days.length };
}

export async function generateSchedule(
  mosqueId: string,
  opts: { year: number; method: CalculationMethodId; juristic: JuristicMethod },
  requesterId: string,
  requesterRole: string
) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);

  const days = generateYearPrayerSchedule({
    year: opts.year,
    latitude: mosque.latitude,
    longitude: mosque.longitude,
    timezone: mosque.timezone,
    method: opts.method,
    juristic: opts.juristic,
  });

  const schedule = await repo.upsertSchedule(
    mosqueId,
    opts.year,
    "CALCULATION",
    `${opts.method}:${opts.juristic}`,
    days
  );

  notifyMosque(mosqueId);
  void notifyMosqueSubscribers({
    mosqueId,
    type: "TIMETABLE_UPDATED",
    title: `${mosque.name}: ${opts.year} Astronomical Timetable Generated`,
    message: `Generated ${days.length} days using ${opts.method} (${opts.juristic}).`,
    link: `/dashboard/mosques/${mosqueId}/prayer-times`,
    excludeUserId: requesterId,
  });
  return {
    id: schedule.id,
    year: schedule.year,
    source: schedule.source,
    method: schedule.method,
    dayCount: days.length,
  };
}

export async function copyScheduleFromMosque(
  targetMosqueId: string,
  sourceMosqueId: string,
  year: number,
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, targetMosqueId, requesterRole);
  const sourceSchedule = await repo.findScheduleWithDays(sourceMosqueId, year);
  if (!sourceSchedule || sourceSchedule.days.length === 0) {
    throw new AppError(
      404,
      "NO_SOURCE_SCHEDULE",
      `The selected source mosque has no prayer timetable for ${year}`
    );
  }

  const copiedDays = sourceSchedule.days.map((d) => ({
    month: d.month,
    day: d.day,
    fajr: d.fajr,
    shuruq: d.shuruq,
    dhuhr: d.dhuhr,
    asr: d.asr,
    maghrib: d.maghrib,
    isha: d.isha,
  }));

  const schedule = await repo.upsertSchedule(
    targetMosqueId,
    year,
    sourceSchedule.source,
    sourceSchedule.method ?? undefined,
    copiedDays
  );

  notifyMosque(targetMosqueId);
  return { id: schedule.id, year, dayCount: copiedDays.length };
}

export async function updateDay(
  mosqueId: string,
  year: number,
  month: number,
  day: number,
  times: {
    fajr: string;
    shuruq: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  },
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  if (month < 1 || month > 12) throw new AppError(400, "INVALID_MONTH", "Month must be 1–12");
  if (day < 1 || day > 31) throw new AppError(400, "INVALID_DAY", "Day must be 1–31");
  for (const f of PRAYER_FIELDS) validateTime(times[f], f);

  const schedule = await repo.ensureSchedule(mosqueId, year);
  const saved = await repo.upsertDay(schedule.id, month, day, times);
  notifyMosque(mosqueId);
  return saved;
}

export async function bulkUpdateMonth(
  mosqueId: string,
  year: number,
  month: number,
  days: Array<{
    day: number;
    fajr: string;
    shuruq: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  }>,
  requesterId: string,
  requesterRole: string
) {
  if (month < 1 || month > 12) throw new AppError(400, "INVALID_MONTH", "Month must be 1–12");
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);

  for (const d of days) {
    if (d.day < 1 || d.day > 31) throw new AppError(400, "INVALID_DAY", `Invalid day ${d.day}`);
    for (const f of PRAYER_FIELDS) validateTime(d[f], f);
  }

  const res = await repo.upsertMonthDays(mosqueId, year, month, days);
  notifyMosque(mosqueId);
  return res;
}

export async function shiftMonth(
  mosqueId: string,
  year: number,
  month: number,
  minutes: number,
  prayers: PrayerField[] | undefined,
  requesterId: string,
  requesterRole: string
) {
  if (month < 1 || month > 12) throw new AppError(400, "INVALID_MONTH", "Month must be 1–12");
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);

  const schedule = await repo.findScheduleWithDays(mosqueId, year);
  const existing = schedule?.days.filter((d) => d.month === month) ?? [];
  if (existing.length === 0) {
    throw new AppError(404, "NO_SCHEDULE", "No prayer days found in this month to shift");
  }

  const targets = new Set<PrayerField>(prayers?.length ? prayers : PRAYER_FIELDS);
  const shifted = existing.map((d) => ({
    day: d.day,
    fajr: targets.has("fajr") ? shiftHHMM(d.fajr, minutes) : d.fajr,
    shuruq: targets.has("shuruq") ? shiftHHMM(d.shuruq, minutes) : d.shuruq,
    dhuhr: targets.has("dhuhr") ? shiftHHMM(d.dhuhr, minutes) : d.dhuhr,
    asr: targets.has("asr") ? shiftHHMM(d.asr, minutes) : d.asr,
    maghrib: targets.has("maghrib") ? shiftHHMM(d.maghrib, minutes) : d.maghrib,
    isha: targets.has("isha") ? shiftHHMM(d.isha, minutes) : d.isha,
  }));

  const res = await repo.upsertMonthDays(mosqueId, year, month, shifted);
  notifyMosque(mosqueId);
  return { ...res, minutes };
}

export async function applyFixingRules(
  mosqueId: string,
  opts: {
    year: number;
    month?: number;
    rules: PrayerFixingRules;
  },
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);

  // Persist fixing rules into MosqueConfig.calculation.fixing
  const existingCfg = await getMosqueConfig(mosqueId);
  const existingCalc =
    ((existingCfg?.calculation as Record<string, unknown> | undefined) ?? {});
  await upsertMosqueConfig(mosqueId, {
    calculation: { ...existingCalc, fixing: opts.rules } as unknown as Prisma.InputJsonValue,
  });

  const schedule = await repo.findScheduleWithDays(mosqueId, opts.year);
  if (!schedule || schedule.days.length === 0) {
    notifyMosque(mosqueId);
    return { year: opts.year, month: opts.month ?? null, updatedDays: 0, rules: opts.rules };
  }

  let updatedDays = 0;
  if (opts.month !== undefined) {
    if (opts.month < 1 || opts.month > 12) {
      throw new AppError(400, "INVALID_MONTH", "Month must be 1–12");
    }
    const targetDays = schedule.days.filter((d) => d.month === opts.month);
    if (targetDays.length > 0) {
      const fixed = targetDays.map((d) => applyFixingRulesToDay({
        day: d.day,
        fajr: d.fajr,
        shuruq: d.shuruq,
        dhuhr: d.dhuhr,
        asr: d.asr,
        maghrib: d.maghrib,
        isha: d.isha,
      }, opts.rules));
      await repo.upsertMonthDays(mosqueId, opts.year, opts.month, fixed);
      updatedDays = fixed.length;
    }
  } else {
    const fixedAll = schedule.days.map((d) =>
      applyFixingRulesToDay(
        {
          month: d.month,
          day: d.day,
          fajr: d.fajr,
          shuruq: d.shuruq,
          dhuhr: d.dhuhr,
          asr: d.asr,
          maghrib: d.maghrib,
          isha: d.isha,
        },
        opts.rules
      )
    );
    await repo.upsertSchedule(
      mosqueId,
      opts.year,
      schedule.source,
      schedule.method ?? undefined,
      fixedAll
    );
    updatedDays = fixedAll.length;
  }

  notifyMosque(mosqueId);
  return { year: opts.year, month: opts.month ?? null, updatedDays, rules: opts.rules };
}

export async function clearMonth(
  mosqueId: string,
  year: number,
  month: number,
  requesterId: string,
  requesterRole: string
) {
  if (month < 1 || month > 12) throw new AppError(400, "INVALID_MONTH", "Month must be 1–12");
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const res = await repo.deleteMonthDays(mosqueId, year, month);
  notifyMosque(mosqueId);
  return res;
}

export async function exportScheduleCsv(mosqueId: string, year: number, month?: number) {
  const schedule = await repo.findScheduleWithDays(mosqueId, year);
  const days = schedule?.days ?? [];
  if (month !== undefined) {
    const filtered = days.filter((d) => d.month === month);
    const lines = ["Day,Fajr,Shuruk,Duhr,Asr,Maghrib,Isha"];
    for (const d of filtered) {
      lines.push(
        `${String(d.day).padStart(2, "0")},${d.fajr},${d.shuruq},${d.dhuhr},${d.asr},${d.maghrib},${d.isha}`
      );
    }
    return lines.join("\n");
  }
  const lines = ["Month,Day,Fajr,Shuruq,Dhuhr,Asr,Maghrib,Isha"];
  for (const d of days) {
    lines.push(
      `${String(d.month).padStart(2, "0")},${String(d.day).padStart(2, "0")},${d.fajr},${d.shuruq},${d.dhuhr},${d.asr},${d.maghrib},${d.isha}`
    );
  }
  return lines.join("\n");
}

export async function getWidgetData(mosqueId: string) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

  const { year, month, day } = getMosqueLocalDate(mosque.timezone);
  const { year: tYear, month: tMonth, day: tDay } = getMosqueLocalDate(mosque.timezone, 1);

  const [
    todayResult,
    tomorrowResult,
    flashMessages,
    announcements,
    mobileAnnouncements,
    upcomingEvents,
  ] = await Promise.all([
    repo.findDay(mosqueId, year, month, day),
    repo.findDay(mosqueId, tYear, tMonth, tDay),
    repo.findFlashMessages(mosqueId),
    repo.findActiveMainScreenAnnouncements(mosqueId),
    repo.findActiveMobileAnnouncements(mosqueId),
    repo.findUpcomingEvents(mosqueId),
  ]);

  const today = todayResult?.days[0] ?? null;
  const tomorrow = tomorrowResult?.days[0] ?? null;

  return {
    mosque: {
      id: mosque.id,
      slug: mosque.slug,
      name: mosque.name,
      address: mosque.address,
      zipcode: mosque.zipcode,
      city: mosque.city,
      countryCode: mosque.countryCode,
      latitude: mosque.latitude,
      longitude: mosque.longitude,
      timezone: mosque.timezone,
      phone: mosque.phone,
      email: mosque.email,
      website: mosque.website,
      logoUrl: mosque.logoUrl,
      paymentUrl: mosque.paymentUrl,
      associationName: mosque.associationName,
      capacityMen: mosque.capacityMen,
      capacityWomen: mosque.capacityWomen,
      facilities: mosque.facilities,
      config: mosque.config,
    },
    scheduleMeta: {
      source: todayResult?.source ?? null,
      method: todayResult?.method ?? null,
    },
    today: today
      ? {
          year,
          month,
          day,
          fajr: today.fajr,
          shuruq: today.shuruq,
          dhuhr: today.dhuhr,
          asr: today.asr,
          maghrib: today.maghrib,
          isha: today.isha,
        }
      : null,
    tomorrow: tomorrow
      ? {
          year: tYear,
          month: tMonth,
          day: tDay,
          fajr: tomorrow.fajr,
          shuruq: tomorrow.shuruq,
          dhuhr: tomorrow.dhuhr,
          asr: tomorrow.asr,
          maghrib: tomorrow.maghrib,
          isha: tomorrow.isha,
        }
      : null,
    flashMessages,
    announcements,
    mobileAnnouncements,
    upcomingEvents,
  };
}
