import express, { type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import * as svc from "./mosque.service.js";
import { fridayEntrySchema, iqamahChangeSchema } from "./upcoming.js";
import { RESERVED_SLUGS, type PhotoKind } from "./approval.js";
import { AppError } from "../../middleware/error.js";
import { addClient, removeClient, notifyMosque, getConnectedClientCount } from "./sse.js";

const emptyToUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema);

const safeImageUrl = z
  .string()
  .trim()
  .refine(
    (val) => /^https?:\/\/.+/.test(val) || /^\/[a-zA-Z0-9._/-]+$/.test(val),
    "Provide a valid http(s) URL or local media path"
  );

// These become links on public pages, so nothing but a web address may be stored.
const webUrl = z
  .string()
  .url()
  .refine((val) => /^https?:\/\//i.test(val), "Use a web address that starts with http:// or https://");

const createSchema = z.object({
  name: z.string().min(2),
  slug: emptyToUndefined(
    z
      .string()
      .min(2)
      .regex(/^[a-z0-9-]+$/)
      .refine((val) => !RESERVED_SLUGS.has(val), "This page address is used by the site. Choose another one.")
      .optional()
  ),
  address: z.string().min(2),
  city: z.string().min(1),
  zipcode: z.string().default(""),
  countryCode: z.string().length(2),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(90 * 2),
  timezone: z.string().min(1),
  type: z.enum(["MOSQUE", "MUSALLA", "HOME"]).optional(),
  status: z.enum(["ONLINE", "OFFLINE"]).optional(),
  phone: emptyToUndefined(z.string().optional()),
  email: emptyToUndefined(z.string().email().optional()),
  website: emptyToUndefined(webUrl.optional()),
  associationName: emptyToUndefined(z.string().optional()),
  logoUrl: emptyToUndefined(safeImageUrl.optional()),
  paymentUrl: emptyToUndefined(webUrl.optional()),
  capacityMen: z.number().int().min(0).optional(),
  capacityWomen: z.number().int().min(0).optional(),
  facilities: z.record(z.boolean()).optional(),
});

const updateSchema = createSchema.partial();

// GET /mosques
export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce
          .number()
          .default(20)
          .transform((n) => Math.min(Math.max(n, 1), 100)),
        search: z.string().optional(),
        city: z.string().optional(),
        countryCode: z.string().optional(),
        status: z.enum(["ONLINE", "OFFLINE"]).optional(),
        mine: z.enum(["true", "false"]).optional(),
      })
      .parse(req.query);

    const { mine, ...filters } = q;
    if (mine === "true" && !req.user) throw new AppError(401, "MISSING_TOKEN", "Authentication required");
    const mineFor = mine === "true" ? { id: req.user!.sub, role: req.user!.role } : undefined;
    const { items, total } = await svc.listMosques({ ...filters, mineFor });
    const totalPages = Math.ceil(total / q.limit);

    res.json({
      success: true,
      data: items,
      meta: { page: q.page, limit: q.limit, total, totalPages },
    });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/nearby
export async function listNearby(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z
      .object({
        lat: z.coerce.number().min(-90).max(90),
        lng: z.coerce.number().min(-180).max(180),
        radiusKm: z.coerce.number().min(0.5).max(500).default(50),
        limit: z.coerce.number().int().min(1).max(100).default(25),
      })
      .parse(req.query);
    const data = await svc.listNearbyMosques(q);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/stats/overview
export async function overviewStats(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.getOverviewStats(req.user!.sub, req.user!.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/audit-logs  &  GET /mosques/:id/audit-logs
export async function listAuditLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z
      .object({
        entity: z.string().optional(),
        actor: z.string().trim().max(120).optional(),
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
        limit: z.coerce
          .number()
          .int()
          .default(40)
          .transform((n) => Math.min(Math.max(n, 1), 200)),
      })
      .parse(req.query);
    const data = await svc.listAuditLogs(req.user!.sub, req.user!.role, {
      mosqueId: req.params.id,
      entity: q.entity || undefined,
      actor: q.actor || undefined,
      from: q.from,
      to: q.to,
      limit: q.limit,
    });
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:slug
export async function getBySlugOrId(req: Request, res: Response, next: NextFunction) {
  try {
    const param = req.params.slug;
    const data = await svc.getMosqueBySlugOrId(param, req.user?.sub, req.user?.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// POST /mosques
export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createSchema.parse(req.body);
    const data = await svc.createMosque(body, { id: req.user!.sub, role: req.user!.role });
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/approvals
export async function listApprovals(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ success: true, data: await svc.listPendingMosques() });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:id/approve
export async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.approveMosque(req.params.id);
    notifyMosque(req.params.id);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:id/decline
export async function decline(req: Request, res: Response, next: NextFunction) {
  try {
    const { reason } = z.object({ reason: z.string().trim().min(3).max(500) }).parse(req.body);
    const data = await svc.declineMosque(req.params.id, reason);
    notifyMosque(req.params.id);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:id/request-approval
export async function requestApproval(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.requestApproval(req.params.id, req.user!.sub, req.user!.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:id/approval-photos
export async function listApprovalPhotos(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.listApprovalPhotos(req.params.id, req.user!.sub, req.user!.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:id/approval-photos/:kind
export async function getApprovalPhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const { id, kind } = req.params;
    const photo = await svc.getApprovalPhoto(id, kind as PhotoKind, req.user!.sub, req.user!.role);
    res.setHeader("Cache-Control", "private, no-store");
    res.type("jpeg").send(photo);
  } catch (e) {
    next(e);
  }
}

const readJpeg = express.raw({ type: "image/jpeg", limit: svc.MAX_PHOTO_BYTES });

/** The body of the request is the photo itself. */
export function readPhoto(req: Request, res: Response, next: NextFunction) {
  readJpeg(req, res, (err?: unknown) => {
    const tooLarge = (err as { type?: string } | undefined)?.type === "entity.too.large";
    next(tooLarge ? new AppError(413, "FILE_TOO_LARGE", "This photo is too large. Send a smaller one.") : err);
  });
}

// PUT /mosques/:id/approval-photos/:kind
export async function saveApprovalPhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const { id, kind } = req.params;
    const data = await svc.saveApprovalPhoto(id, kind as PhotoKind, req.body, req.user!.sub, req.user!.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// PATCH /mosques/:id
export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const body = updateSchema.parse(req.body);
    const data = await svc.updateMosque(req.params.id, body, req.user!.sub, req.user!.role);
    notifyMosque(req.params.id);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// DELETE /mosques/:id
export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await svc.deleteMosque(req.params.id, req.user!.sub, req.user!.role);
    res.json({ success: true, data: { deleted: true } });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:id/config
export async function getConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.getMosqueConfig(req.params.id, req.user!.sub, req.user!.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// PATCH /mosques/:id/config/:section
export async function updateConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.record(z.unknown()).parse(req.body);
    const data = await svc.updateConfig(
      req.params.id,
      req.params.section,
      body,
      req.user!.sub,
      req.user!.role
    );
    notifyMosque(req.params.id);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// PUT /mosques/:id/iqamah-changes
export async function setIqamahChanges(req: Request, res: Response, next: NextFunction) {
  try {
    const { changes } = z.object({ changes: z.array(iqamahChangeSchema).max(60) }).parse(req.body);
    const data = await svc.setIqamahChanges(req.params.id, changes, req.user!.sub, req.user!.role);
    notifyMosque(req.params.id);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// PUT /mosques/:id/friday-rota
export async function setFridayRota(req: Request, res: Response, next: NextFunction) {
  try {
    const { rota } = z.object({ rota: z.array(fridayEntrySchema).max(160) }).parse(req.body);
    const data = await svc.setFridayRota(req.params.id, rota, req.user!.sub, req.user!.role);
    notifyMosque(req.params.id);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:id/broadcast
export async function broadcast(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        type: z
          .enum(["config-updated", "flash-now", "refresh", "play-announcement"])
          .default("config-updated"),
        message: z.string().max(300).optional(),
        announcementId: z.string().max(64).optional(),
      })
      .parse(req.body);
    const data = await svc.broadcastToDisplay(
      req.params.id,
      body,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:id/stream-status
export async function streamStatus(req: Request, res: Response, next: NextFunction) {
  try {
    res.json({
      success: true,
      data: { connectedScreens: getConnectedClientCount(req.params.id) },
    });
  } catch (e) {
    next(e);
  }
}

// GET /mosques/:id/stream (public — long-lived SSE for display clients)
export function streamEvents(req: Request, res: Response): void {
  const { id } = req.params;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  res.write(`data: {"type":"connected"}\n\n`);
  addClient(id, res);

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      // closed
    }
  }, 25_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    removeClient(id, res);
  });
}

// ─── Staff CRUD ───────────────────────────────────────────────────────────────

export async function listUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.getMosqueUsers(req.params.id, req.user!.sub, req.user!.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function addUser(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        userId: z.string().optional(),
        email: z.string().trim().toLowerCase().email().optional(),
        role: z.enum(["MOSQUE_ADMIN", "STAFF"]).default("STAFF"),
      })
      .parse(req.body);
    const data = await svc.addMosqueUser(req.params.id, body, req.user!.sub, req.user!.role);
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function updateUserRole(req: Request, res: Response, next: NextFunction) {
  try {
    const { role } = z.object({ role: z.enum(["MOSQUE_ADMIN", "STAFF"]) }).parse(req.body);
    const data = await svc.updateMosqueUserRole(
      req.params.id,
      req.params.userId,
      role,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function removeUser(req: Request, res: Response, next: NextFunction) {
  try {
    await svc.removeMosqueUser(
      req.params.id,
      req.params.userId,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data: { removed: true } });
  } catch (e) {
    next(e);
  }
}

// POST /mosques/:id/transfer
export async function transferOwnership(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        email: z.string().trim().toLowerCase().email(),
        keepSelfAsStaff: z.boolean().default(true),
      })
      .parse(req.body);
    const data = await svc.transferMosqueOwnership(
      req.params.id,
      body,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// ─── Mosque Media Gallery CRUD ────────────────────────────────────────────────

export async function listImages(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.listMosqueImages(req.params.id);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function addImage(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        url: safeImageUrl,
        kind: z.enum(["exterior", "interior", "logo", "gallery"]).default("gallery"),
      })
      .parse(req.body);
    const data = await svc.addMosqueImage(req.params.id, body, req.user!.sub, req.user!.role);
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function updateImage(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        url: safeImageUrl.optional(),
        kind: z.enum(["exterior", "interior", "logo", "gallery"]).optional(),
      })
      .parse(req.body);
    const data = await svc.updateMosqueImage(
      req.params.id,
      req.params.imageId,
      body,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function removeImage(req: Request, res: Response, next: NextFunction) {
  try {
    await svc.deleteMosqueImage(
      req.params.id,
      req.params.imageId,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data: { deleted: true } });
  } catch (e) {
    next(e);
  }
}
