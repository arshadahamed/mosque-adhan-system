import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../../config/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireMinRole } from "../../middleware/rbac.js";
import { auditLog } from "../../middleware/audit.js";
import { AppError } from "../../middleware/error.js";
import { getTotalConnectedClients } from "../mosque/sse.js";
import { WHERE_APPROVED } from "../mosque/approval.js";

const router: IRouter = Router();

const GLOBAL_SETTINGS_KEY = "platform:global";

const DEFAULT_GLOBAL_SETTINGS = {
  bannerText: "",
  registrationOpen: true,
  defaultCalcMethod: "MWL" as const,
};

// ─── Favorites (/api/v1/favorites) ────────────────────────────────────────────

router.get(
  "/favorites",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rows = await prisma.favorite.findMany({
        where: { userId: req.user!.sub },
        include: {
          mosque: {
            select: {
              id: true,
              slug: true,
              name: true,
              city: true,
              countryCode: true,
              timezone: true,
              status: true,
            },
          },
        },
      });
      res.json({ success: true, data: rows });
    } catch (e) {
      next(e);
    }
  }
);

router.post(
  "/favorites",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { mosqueId } = z.object({ mosqueId: z.string().min(1) }).parse(req.body);
      const mosque = await prisma.mosque.findFirst({ where: { AND: [{ id: mosqueId }, WHERE_APPROVED] } });
      if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

      const fav = await prisma.favorite.upsert({
        where: { userId_mosqueId: { userId: req.user!.sub, mosqueId } },
        create: { userId: req.user!.sub, mosqueId },
        update: {},
      });
      res.status(201).json({ success: true, data: fav });
    } catch (e) {
      next(e);
    }
  }
);

router.delete(
  "/favorites/:mosqueId",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await prisma.favorite.deleteMany({
        where: { userId: req.user!.sub, mosqueId: req.params.mosqueId },
      });
      res.json({ success: true, data: { removed: true } });
    } catch (e) {
      next(e);
    }
  }
);

// ─── Notifications (/api/v1/notifications) ────────────────────────────────────

router.get(
  "/notifications",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rows = await prisma.notification.findMany({
        where: { userId: req.user!.sub },
        orderBy: { createdAt: "desc" },
        take: 50,
      });
      res.json({ success: true, data: rows });
    } catch (e) {
      next(e);
    }
  }
);

router.patch(
  "/notifications/:id/read",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await prisma.notification.updateMany({
        where: { id: req.params.id, userId: req.user!.sub },
        data: { readAt: new Date() },
      });
      res.json({ success: true, data: { updated: updated.count > 0 } });
    } catch (e) {
      next(e);
    }
  }
);

router.post(
  "/notifications/read-all",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await prisma.notification.updateMany({
        where: { userId: req.user!.sub, readAt: null },
        data: { readAt: new Date() },
      });
      res.json({ success: true, data: { count: updated.count } });
    } catch (e) {
      next(e);
    }
  }
);

// Subscribe to a mosque's updates (API.md §2.9)
router.post(
  "/mosques/:mosqueId/subscribe",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const mosque = await prisma.mosque.findUnique({ where: { id: req.params.mosqueId } });
      if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

      const fav = await prisma.favorite.upsert({
        where: { userId_mosqueId: { userId: req.user!.sub, mosqueId: mosque.id } },
        create: { userId: req.user!.sub, mosqueId: mosque.id },
        update: {},
      });

      if (prisma.notification?.create) {
        await prisma.notification
          .create({
            data: {
              userId: req.user!.sub,
              type: "MOSQUE_SUBSCRIBED",
              channel: "IN_APP",
              payload: {
                mosqueId: mosque.id,
                title: `Subscribed to ${mosque.name}`,
                message: "You will receive updates for timetables, broadcasts, and events.",
                link: `/mosques/${mosque.slug}/mobile`,
              },
              sentAt: new Date(),
            },
          })
          .catch(() => null);
      }

      res.status(201).json({ success: true, data: { subscribed: true, favorite: fav } });
    } catch (e) {
      next(e);
    }
  }
);

// ─── Global Platform Settings (/api/v1/settings) ─────────────────────────────

router.get("/settings", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const row = await prisma.setting.findUnique({ where: { key: GLOBAL_SETTINGS_KEY } });
    const value = {
      ...DEFAULT_GLOBAL_SETTINGS,
      ...((row?.value as Record<string, unknown> | undefined) ?? {}),
    };
    res.json({ success: true, data: value });
  } catch (e) {
    next(e);
  }
});

router.patch(
  "/settings",
  authenticate,
  requireMinRole("SUPER_ADMIN"),
  auditLog("settings.update", "setting"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const patch = z
        .object({
          bannerText: z.string().trim().max(240).optional(),
          registrationOpen: z.boolean().optional(),
          defaultCalcMethod: z
            .enum(["MWL", "ISNA", "KARACHI", "MAKKAH", "EGYPT", "UOIF"])
            .optional(),
        })
        .parse(req.body);

      const existing = await prisma.setting.findUnique({ where: { key: GLOBAL_SETTINGS_KEY } });
      const merged = {
        ...DEFAULT_GLOBAL_SETTINGS,
        ...((existing?.value as Record<string, unknown> | undefined) ?? {}),
        ...patch,
      };
      await prisma.setting.upsert({
        where: { key: GLOBAL_SETTINGS_KEY },
        create: { key: GLOBAL_SETTINGS_KEY, value: merged },
        update: { value: merged },
      });
      res.json({ success: true, data: merged });
    } catch (e) {
      next(e);
    }
  }
);

// ─── Platform & Sanctuary Analytics Overview (/api/v1/analytics/overview) ────

router.get(
  "/analytics/overview",
  authenticate,
  requireMinRole("STAFF"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const isSuperAdmin = req.user!.role === "SUPER_ADMIN";
      const [
        totalMosques,
        onlineMosques,
        totalUsers,
        verifiedUsers,
        twoFactorUsers,
        activeSessions,
        totalFavorites,
        mosquesWithSchedules,
        topMosquesRaw,
      ] = await Promise.all([
        prisma.mosque.count(),
        prisma.mosque.count({ where: { status: "ONLINE" } }),
        isSuperAdmin && prisma.user?.count ? prisma.user.count() : Promise.resolve(0),
        isSuperAdmin && prisma.user?.count
          ? prisma.user.count({ where: { emailVerified: true } })
          : Promise.resolve(0),
        isSuperAdmin && prisma.user?.count
          ? prisma.user.count({ where: { twoFactorEnabled: true } })
          : Promise.resolve(0),
        isSuperAdmin && prisma.session?.count ? prisma.session.count() : Promise.resolve(0),
        prisma.favorite?.count ? prisma.favorite.count() : Promise.resolve(0),
        prisma.mosque.count({ where: { schedules: { some: {} } } }),
        prisma.mosque.findMany({
          where: { status: "ONLINE" },
          take: 6,
          select: {
            id: true,
            slug: true,
            name: true,
            city: true,
            countryCode: true,
            _count: {
              select: {
                favorites: true,
                announcements: true,
                events: true,
                schedules: true,
              },
            },
          },
          orderBy: { updatedAt: "desc" },
        }),
      ]);

      const popularMosques = topMosquesRaw
        .map((m) => ({
          id: m.id,
          slug: m.slug,
          name: m.name,
          city: m.city,
          countryCode: m.countryCode,
          favorites: m._count?.favorites ?? 0,
          announcements: m._count?.announcements ?? 0,
          events: m._count?.events ?? 0,
          schedules: m._count?.schedules ?? 0,
        }))
        .sort((a, b) => b.favorites + b.announcements - (a.favorites + a.announcements))
        .slice(0, 5);

      const mem = process.memoryUsage();
      res.json({
        success: true,
        data: {
          mosques: {
            total: totalMosques,
            online: onlineMosques,
            offline: Math.max(0, totalMosques - onlineMosques),
            scheduledCoveragePct:
              totalMosques > 0 ? Math.round((mosquesWithSchedules / totalMosques) * 100) : 0,
          },
          users: isSuperAdmin
            ? {
                total: totalUsers,
                verified: verifiedUsers,
                twoFactorEnabled: twoFactorUsers,
                twoFactorPct:
                  totalUsers > 0 ? Math.round((twoFactorUsers / totalUsers) * 100) : 0,
                activeSessions,
              }
            : null,
          engagement: {
            totalFavorites,
            connectedSseScreens: getTotalConnectedClients(),
          },
          popularMosques,
          system: isSuperAdmin
            ? {
                uptimeSec: Math.round(process.uptime()),
                heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
                nodeVersion: process.version,
              }
            : null,
        },
      });
    } catch (e) {
      next(e);
    }
  }
);

export default router;
