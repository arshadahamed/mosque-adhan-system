import { createHash } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as svc from "./prayer.service.js";

function sendJsonWithEtag(req: Request, res: Response, body: unknown, maxAgeSec = 15) {
  const serialized = JSON.stringify(body);
  // The time of the reply is left out, or unchanged data would never match an earlier reply.
  const content = JSON.stringify(body, (key, value) => (key === "generatedAt" ? undefined : value));
  const etag = `"${createHash("sha256").update(content).digest("hex").slice(0, 24)}"`;
  res.setHeader("ETag", etag);
  res.setHeader(
    "Cache-Control",
    `public, max-age=${maxAgeSec}, stale-while-revalidate=${maxAgeSec * 3}`
  );
  const ifNoneMatch = req.header("if-none-match");
  if (ifNoneMatch && ifNoneMatch.split(",").map((s) => s.trim()).includes(etag)) {
    res.status(304).end();
    return;
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.status(200).send(serialized);
}

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:MM");

const daySchema = z.object({
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
  fajr: timeSchema,
  shuruq: timeSchema,
  dhuhr: timeSchema,
  asr: timeSchema,
  maghrib: timeSchema,
  isha: timeSchema,
});

// GET /mosques/:mosqueId/prayer-times/today
export async function getToday(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.getToday(req.params.mosqueId);
    sendJsonWithEtag(req, res, { success: true, data }, 30);
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:mosqueId/prayer-times/:year/export
export async function exportCsv(req: Request, res: Response, next: NextFunction) {
  try {
    const year = parseInt(req.params.year, 10);
    const month = req.query.month ? parseInt(String(req.query.month), 10) : undefined;
    const csv = await svc.exportScheduleCsv(req.params.mosqueId, year, month);
    const filename = month
      ? `prayer-times-${year}-${String(month).padStart(2, "0")}.csv`
      : `prayer-times-${year}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:mosqueId/prayer-times/:year/:month
export async function getMonth(req: Request, res: Response, next: NextFunction) {
  try {
    const year = parseInt(req.params.year, 10);
    const month = parseInt(req.params.month, 10);
    const data = await svc.getScheduleForMonth(req.params.mosqueId, year, month, {
      estimate: req.query.estimate === "1",
    });
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:mosqueId/prayer-times/years
export async function listYears(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.listYears(req.params.mosqueId);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:mosqueId/prayer-times/generate
export async function generateSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        year: z.number().int().min(2000).max(2100),
        method: z.enum(["MWL", "ISNA", "KARACHI", "MAKKAH", "EGYPT", "UOIF"]).default("MWL"),
        juristic: z.enum(["SHAFI", "HANAFI"]).default("SHAFI"),
      })
      .parse(req.body);

    const data = await svc.generateSchedule(
      req.params.mosqueId,
      body,
      req.user!.sub,
      req.user!.role
    );
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:mosqueId/prayer-times/check
export async function checkSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.checkSchedule(req.params.mosqueId, req.user!.sub, req.user!.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:mosqueId/prayer-times/rollover
export async function rolloverSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const { year } = z.object({ year: z.number().int().min(2000).max(2100) }).parse(req.body);
    const data = await svc.rolloverSchedule(
      req.params.mosqueId,
      year,
      req.user!.sub,
      req.user!.role
    );
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:mosqueId/prayer-times/copy
export async function copySchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        sourceMosqueId: z.string().min(1),
        year: z.number().int().min(2000).max(2100),
      })
      .parse(req.body);

    const data = await svc.copyScheduleFromMosque(
      req.params.mosqueId,
      body.sourceMosqueId,
      body.year,
      req.user!.sub,
      req.user!.role
    );
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:mosqueId/prayer-times
export async function uploadSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        year: z.number().int().min(2000).max(2100),
        source: z.enum(["CALENDAR", "CALCULATION", "FIXED"]).optional(),
        method: z.string().optional(),
        days: z.array(daySchema).min(1),
      })
      .parse(req.body);

    const data = await svc.uploadSchedule(
      req.params.mosqueId,
      body,
      req.user!.sub,
      req.user!.role
    );
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// PATCH /mosques/:mosqueId/prayer-times/:year/:month/shift
export async function shiftMonth(req: Request, res: Response, next: NextFunction) {
  try {
    const year = parseInt(req.params.year, 10);
    const month = parseInt(req.params.month, 10);
    const body = z
      .object({
        minutes: z.number().int().min(-120).max(120),
        prayers: z
          .array(z.enum(["fajr", "shuruq", "dhuhr", "asr", "maghrib", "isha"]))
          .optional(),
      })
      .parse(req.body);

    const data = await svc.shiftMonth(
      req.params.mosqueId,
      year,
      month,
      body.minutes,
      body.prayers,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// PATCH /mosques/:mosqueId/prayer-times/:year/:month/:day
export async function updateDay(req: Request, res: Response, next: NextFunction) {
  try {
    const year = parseInt(req.params.year, 10);
    const month = parseInt(req.params.month, 10);
    const day = parseInt(req.params.day, 10);
    const times = z
      .object({
        fajr: timeSchema,
        shuruq: timeSchema,
        dhuhr: timeSchema,
        asr: timeSchema,
        maghrib: timeSchema,
        isha: timeSchema,
      })
      .parse(req.body);

    const data = await svc.updateDay(
      req.params.mosqueId,
      year,
      month,
      day,
      times,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// PATCH /mosques/:mosqueId/prayer-times/:year/:month
export async function bulkUpdateMonth(req: Request, res: Response, next: NextFunction) {
  try {
    const year = parseInt(req.params.year, 10);
    const month = parseInt(req.params.month, 10);
    const monthDaySchema = z.object({
      day: z.number().int().min(1).max(31),
      fajr: timeSchema,
      shuruq: timeSchema,
      dhuhr: timeSchema,
      asr: timeSchema,
      maghrib: timeSchema,
      isha: timeSchema,
    });
    const { days } = z.object({ days: z.array(monthDaySchema).min(1).max(31) }).parse(req.body);
    const data = await svc.bulkUpdateMonth(
      req.params.mosqueId,
      year,
      month,
      days,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// PATCH /mosques/:mosqueId/prayer-times/fixing
export async function applyFixing(req: Request, res: Response, next: NextFunction) {
  try {
    const clampSchema = z.object({
      min: timeSchema.optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
      max: timeSchema.optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
    });
    const body = z
      .object({
        year: z.number().int().min(2000).max(2100),
        month: z.number().int().min(1).max(12).optional(),
        rules: z.object({
          clamps: z
            .object({
              fajr: clampSchema.optional(),
              dhuhr: clampSchema.optional(),
              asr: clampSchema.optional(),
              maghrib: clampSchema.optional(),
              isha: clampSchema.optional(),
            })
            .optional(),
          fajrBeforeShuruqMins: z.number().int().min(0).max(240).nullable().optional(),
          dhuhrBeforeAsrMins: z.number().int().min(0).max(360).nullable().optional(),
          ishaAfterMaghribMins: z.number().int().min(0).max(240).nullable().optional(),
        }),
      })
      .parse(req.body);

    const data = await svc.applyFixingRules(
      req.params.mosqueId,
      body,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// DELETE /mosques/:mosqueId/prayer-times/:year/:month
export async function clearMonth(req: Request, res: Response, next: NextFunction) {
  try {
    const year = parseInt(req.params.year, 10);
    const month = parseInt(req.params.month, 10);
    const data = await svc.clearMonth(
      req.params.mosqueId,
      year,
      month,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:mosqueId/widget
export async function getWidget(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.getWidgetData(req.params.mosqueId);
    sendJsonWithEtag(req, res, { success: true, data }, 15);
  } catch (e) {
    next(e);
  }
}
