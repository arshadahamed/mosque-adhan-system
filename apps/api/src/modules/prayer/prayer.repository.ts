import { prisma } from "../../config/db.js";
import type { Prisma } from "@prisma/client";

export const findSchedule = (mosqueId: string, year: number) =>
  prisma.prayerSchedule.findUnique({ where: { mosqueId_year: { mosqueId, year } } });

export const ensureSchedule = (mosqueId: string, year: number) =>
  prisma.prayerSchedule.upsert({
    where: { mosqueId_year: { mosqueId, year } },
    create: { mosqueId, year, source: "CALENDAR" },
    update: {},
  });

export const findScheduleWithDays = (mosqueId: string, year: number) =>
  prisma.prayerSchedule.findUnique({
    where: { mosqueId_year: { mosqueId, year } },
    include: { days: { orderBy: [{ month: "asc" }, { day: "asc" }] } },
  });

export const findDay = (mosqueId: string, year: number, month: number, day: number) =>
  prisma.prayerSchedule.findUnique({
    where: { mosqueId_year: { mosqueId, year } },
    select: {
      id: true,
      source: true,
      method: true,
      year: true,
      days: { where: { month, day } },
    },
  });

export const upsertSchedule = async (
  mosqueId: string,
  year: number,
  source: string,
  method: string | undefined,
  days: Omit<Prisma.PrayerDayCreateManyScheduleInput, "scheduleId">[]
) => {
  return prisma.$transaction(async (tx) => {
    await tx.prayerSchedule.deleteMany({ where: { mosqueId, year } });
    return tx.prayerSchedule.create({
      data: {
        mosqueId,
        year,
        source: source as Prisma.PrayerScheduleCreateInput["source"],
        method: method ?? null,
        days: { createMany: { data: days } },
      },
      include: { days: false },
    });
  });
};

export const upsertDay = (
  scheduleId: string,
  month: number,
  day: number,
  times: {
    fajr: string;
    shuruq: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  }
) =>
  prisma.prayerDay.upsert({
    where: { scheduleId_month_day: { scheduleId, month, day } },
    create: { scheduleId, month, day, ...times },
    update: times,
  });

export const upsertMonthDays = async (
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
  }>
) => {
  return prisma.$transaction(async (tx) => {
    const schedule = await tx.prayerSchedule.upsert({
      where: { mosqueId_year: { mosqueId, year } },
      create: { mosqueId, year, source: "CALENDAR" },
      update: {},
    });
    await tx.prayerDay.deleteMany({ where: { scheduleId: schedule.id, month } });
    if (days.length > 0) {
      await tx.prayerDay.createMany({
        data: days.map((d) => ({ scheduleId: schedule.id, month, ...d })),
      });
    }
    return { scheduleId: schedule.id, year, month, dayCount: days.length };
  });
};

export const deleteMonthDays = async (mosqueId: string, year: number, month: number) => {
  const schedule = await prisma.prayerSchedule.findUnique({
    where: { mosqueId_year: { mosqueId, year } },
  });
  if (!schedule) return { deleted: 0 };
  const { count } = await prisma.prayerDay.deleteMany({
    where: { scheduleId: schedule.id, month },
  });
  return { deleted: count };
};

export const listScheduleYears = (mosqueId: string) =>
  prisma.prayerSchedule.findMany({
    where: { mosqueId },
    select: { year: true, source: true, method: true },
    orderBy: { year: "desc" },
  });

export const findFlashMessages = (mosqueId: string) =>
  prisma.flashMessage.findMany({
    where: { mosqueId, enabled: true },
    select: { content: true },
    orderBy: { createdAt: "asc" },
  });

export const findActiveMainScreenAnnouncements = (mosqueId: string) => {
  const now = new Date();
  return prisma.announcement.findMany({
    where: {
      mosqueId,
      enabled: true,
      onMainScreen: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    select: {
      id: true,
      title: true,
      subtitle: true,
      type: true,
      content: true,
      imageUrl: true,
      videoUrl: true,
      details: true,
      orientation: true,
      startsAt: true,
      endsAt: true,
      durationSec: true,
      sortOrder: true,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: 15,
  });
};

export const findActiveMobileAnnouncements = (mosqueId: string) => {
  const now = new Date();
  return prisma.announcement.findMany({
    where: {
      mosqueId,
      enabled: true,
      onMobile: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    select: {
      id: true,
      title: true,
      subtitle: true,
      type: true,
      content: true,
      imageUrl: true,
      videoUrl: true,
      details: true,
      orientation: true,
      startsAt: true,
      endsAt: true,
      durationSec: true,
      sortOrder: true,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: 20,
  });
};

export const findUpcomingEvents = (mosqueId: string) =>
  prisma.event.findMany({
    where: {
      mosqueId,
      startsAt: { gte: new Date() },
    },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      startsAt: true,
      endsAt: true,
      location: true,
      imageUrl: true,
    },
    orderBy: { startsAt: "asc" },
    take: 5,
  });
