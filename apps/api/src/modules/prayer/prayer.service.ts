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
  findHiddenMosque,
  upsertMosqueConfig,
} from "../mosque/mosque.repository.js";
import { approvalOf } from "../mosque/approval.js";
import type { Prisma } from "@prisma/client";
import { notifyMosque } from "../mosque/sse.js";
import { notifyMosqueSubscribers } from "../engagement/notifications.service.js";
import { addCalendarDays, getMosqueLocalDate, toDateKey, type LocalDate } from "../../lib/local-date.js";
import {
  PRAYER_FIELDS,
  buildCarriedYear,
  resolveDay,
  resolveDays,
  shiftHHMM,
  type PrayerField,
} from "./rollover.js";

import { checkTimetable } from "./timetable-check.js";

export { getMosqueLocalDate };

/** How far ahead admins are warned about iqamah times that fall before the adhan. */
const CHECK_DAYS_AHEAD = 365;

/** How far ahead screens get their times, so a TV can lose internet for a month. */
const DAYS_AHEAD = 35;

async function assertMosqueAccess(userId: string, mosqueId: string, role: string) {
  if (role === "SUPER_ADMIN") return;
  const link = await findMosqueUser(userId, mosqueId);
  if (!link) throw new AppError(403, "FORBIDDEN", "You do not have access to this mosque");
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function validateTime(t: string, field: string) {
  if (!TIME_RE.test(t)) {
    throw new AppError(400, "INVALID_TIME", `Invalid time "${t}" for field ${field} (expected HH:MM)`);
  }
}

/** Stored timetables covering the given dates, plus earlier years to fall back on. */
function loadYearsFor(mosqueId: string, dates: LocalDate[]) {
  const months = [...new Set(dates.map((d) => d.month))];
  return repo.findSchedulesUpTo(mosqueId, Math.max(...dates.map((d) => d.year)), months);
}

export async function getToday(mosqueId: string) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

  const date = getMosqueLocalDate(mosque.timezone);
  const years = await loadYearsFor(mosqueId, [date]);
  const today = resolveDay(date, years, mosque.timezone);
  if (!today) {
    throw new AppError(404, "NO_SCHEDULE", "No prayer schedule available for today");
  }

  const from = years.find((y) => y.year === (today.estimatedFromYear ?? date.year));
  return { date, ...today, scheduleSource: from?.source };
}

export async function getScheduleForMonth(
  mosqueId: string,
  year: number,
  month: number,
  opts: { estimate?: boolean } = {}
) {
  if (month < 1 || month > 12) throw new AppError(400, "INVALID_MONTH", "Month must be 1–12");

  // Public pages ask for estimates; the admin editor must only ever see what is saved.
  if (opts.estimate) {
    const mosque = await findMosqueById(mosqueId);
    if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
    const first = { year, month, day: 1 };
    const years = await loadYearsFor(mosqueId, [first]);
    const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days = resolveDays(first, length, years, mosque.timezone);
    const own = years.find((y) => y.year === year);
    return {
      year,
      month,
      source: own?.source ?? "CALENDAR",
      method: own?.method ?? null,
      estimated: days.some((d) => d.estimatedFromYear !== undefined),
      days,
    };
  }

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

/** Likely mistakes in the current timetable, and whether next year is ready. */
export async function checkSchedule(mosqueId: string, requesterId: string, requesterRole: string) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);

  const today = getMosqueLocalDate(mosque.timezone);
  const todayKey = toDateKey(today);
  const [current, next] = await Promise.all([
    repo.findScheduleWithDays(mosqueId, today.year),
    repo.findScheduleWithDays(mosqueId, today.year + 1),
  ]);
  const issues = [current, next]
    .filter((s) => s !== null && s.days.length > 0)
    .flatMap((s) => checkTimetable(s!, mosque.timezone))
    // Mistakes on days already gone can no longer mislead anyone.
    .filter((i) => i.kind === "no-summer-time" || (i.kind === "missing-days" ? i.to : i.date) >= todayKey);
  // Until this year's timetable is created, screens repeat last year's times.
  const previous = current ? null : await repo.findScheduleWithDays(mosqueId, today.year - 1);
  const years = [next, current, previous].filter((s) => s !== null);

  return {
    year: today.year,
    hasCurrentYear: Boolean(current?.days.length),
    hasNextYear: Boolean(next?.days.length),
    issues,
    /** The coming year of adhan times, as the screens will show them. */
    days: resolveDays(today, CHECK_DAYS_AHEAD, years, mosque.timezone),
  };
}

/** Creates a missing year from the most recent earlier timetable. Never overwrites saved days. */
export async function rolloverSchedule(
  mosqueId: string,
  year: number,
  requesterId: string,
  requesterRole: string
) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);

  const existing = await repo.findScheduleWithDays(mosqueId, year);
  if (existing && existing.days.length > 0) {
    throw new AppError(409, "SCHEDULE_EXISTS", `A ${year} timetable already exists`);
  }

  const previous = (await repo.listScheduleYears(mosqueId)).filter((y) => y.year < year);
  for (const candidate of previous) {
    const source = await repo.findScheduleWithDays(mosqueId, candidate.year);
    if (!source || source.days.length === 0) continue;
    const days = buildCarriedYear(source, year, mosque.timezone);
    const saved = await repo.upsertSchedule(
      mosqueId,
      year,
      source.source,
      source.method ?? undefined,
      days
    );
    notifyMosque(mosqueId);
    return { id: saved.id, year, copiedFromYear: source.year, dayCount: days.length };
  }
  throw new AppError(404, "NO_SOURCE_SCHEDULE", "There is no earlier timetable to copy from");
}

export async function copyScheduleFromMosque(
  targetMosqueId: string,
  sourceMosqueId: string,
  year: number,
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, targetMosqueId, requesterRole);
  // The source is not part of the address, so the check in front of /mosques/:mosqueId never sees it.
  const hidden = await findHiddenMosque(sourceMosqueId, { id: requesterId, role: requesterRole });
  const sourceSchedule = hidden ? null : await repo.findScheduleWithDays(sourceMosqueId, year);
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

  const date = getMosqueLocalDate(mosque.timezone);
  const lastDate = addCalendarDays(date, DAYS_AHEAD - 1);
  const windowMonths = [0, 15, DAYS_AHEAD - 1].map((n) => ({
    ...addCalendarDays(date, n),
    year: lastDate.year,
  }));

  const [
    years,
    flashMessages,
    announcements,
    laterAnnouncements,
    mobileAnnouncements,
    upcomingEvents,
  ] = await Promise.all([
    loadYearsFor(mosqueId, windowMonths),
    repo.findFlashMessages(mosqueId),
    repo.findActiveMainScreenAnnouncements(mosqueId),
    repo.findLaterMainScreenAnnouncements(mosqueId, new Date(Date.now() + DAYS_AHEAD * 86_400_000)),
    repo.findActiveMobileAnnouncements(mosqueId),
    repo.findUpcomingEvents(mosqueId),
  ]);

  const days = resolveDays(date, DAYS_AHEAD, years, mosque.timezone);
  const dayFor = (d: LocalDate) => days.find((x) => toDateKey(x) === toDateKey(d)) ?? null;
  const today = dayFor(date);
  const tomorrow = dayFor(addCalendarDays(date, 1));
  const firstEstimate = days.find((d) => d.estimatedFromYear !== undefined);
  const source = years.find((y) => y.year === (today?.estimatedFromYear ?? date.year));

  return {
    /** Lets a screen tell which of two saved copies is newer. */
    generatedAt: new Date().toISOString(),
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
      approval: approvalOf(mosque),
    },
    scheduleMeta: {
      source: source?.source ?? null,
      method: source?.method ?? null,
      /** First date in the coming weeks whose times come from an earlier year. */
      estimatedFrom: firstEstimate ? toDateKey(firstEstimate) : null,
      estimatedFromYear: firstEstimate?.estimatedFromYear ?? null,
    },
    today,
    tomorrow,
    days,
    flashMessages,
    announcements,
    /** Starting within the weeks sent above, so a screen that loses its connection has them. */
    laterAnnouncements,
    mobileAnnouncements,
    upcomingEvents,
  };
}
