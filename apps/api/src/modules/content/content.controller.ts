import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as svc from "./content.service.js";

const flexibleDateTime = z.preprocess(
  (v) => {
    if (v === "" || v === null || v === undefined) return undefined;
    if (typeof v === "string") {
      const parsed = new Date(v);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
    }
    return v;
  },
  z.string().datetime().optional()
);

const requiredFlexibleDateTime = z.preprocess(
  (v) => {
    if (typeof v === "string" && v.trim() !== "") {
      const parsed = new Date(v);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
    }
    return v;
  },
  z.string().datetime()
);

const safeMediaUrl = z.preprocess(
  (v) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim()) : v),
  z
    .union([
      z.null(),
      z
        .string()
        .refine(
          (val) => /^https?:\/\/.+/.test(val) || /^\/[a-zA-Z0-9._/-]+$/.test(val),
          "Must be a valid http(s) URL or local /images/... path"
        ),
    ])
    .optional()
);

const announcementDetailsSchema = z
  .object({
    category: z.string().max(60).optional(),
    dateLabel: z.string().max(120).optional(),
    location: z.string().max(120).optional(),
    speakerOrContact: z.string().max(120).optional(),
    qrUrl: safeMediaUrl,
    layout: z.enum(["split", "cinema", "card"]).optional(),
    mediaFit: z.enum(["contain", "cover"]).optional(),
    muted: z.boolean().optional(),
    loop: z.boolean().optional(),
    showDetails: z.boolean().optional(),
    accentColor: z.enum(["gold", "emerald", "sky", "amber", "rose"]).optional(),
  })
  .passthrough();

const announcementSchema = z.object({
  title: z.string().min(1),
  type: z.enum(["TEXT", "IMAGE", "VIDEO"]).optional(),
  subtitle: z.string().max(240).nullable().optional(),
  content: z.string().nullable().optional(),
  imageUrl: safeMediaUrl,
  videoUrl: safeMediaUrl,
  details: announcementDetailsSchema.optional(),
  orientation: z.enum(["landscape", "portrait"]).optional(),
  isEvent: z.boolean().optional(),
  startsAt: flexibleDateTime,
  endsAt: flexibleDateTime,
  durationSec: z.coerce.number().int().min(5).max(300).optional(),
  enabled: z.boolean().optional(),
  onMainScreen: z.boolean().optional(),
  onMobile: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

const emptyToUndefinedUrl = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v),
  z
    .string()
    .refine(
      (val) => /^https?:\/\/.+/.test(val) || /^\/[a-zA-Z0-9._/-]+$/.test(val),
      "Must be a valid http(s) URL or local /images/... path"
    )
    .optional()
);

const eventSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  startsAt: requiredFlexibleDateTime,
  endsAt: flexibleDateTime,
  location: z.string().optional(),
  imageUrl: emptyToUndefinedUrl,
});

// ─── Announcements ────────────────────────────────────────────────────────────

export async function listAnnouncements(req: Request, res: Response, next: NextFunction) {
  try {
    const publicOnly = !req.user;
    const data = await svc.listAnnouncements(req.params.mosqueId, publicOnly);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function createAnnouncement(req: Request, res: Response, next: NextFunction) {
  try {
    const body = announcementSchema.parse(req.body);
    const data = await svc.createAnnouncement(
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

export async function updateAnnouncement(req: Request, res: Response, next: NextFunction) {
  try {
    const body = announcementSchema.partial().parse(req.body);
    const data = await svc.updateAnnouncement(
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

export async function deleteAnnouncement(req: Request, res: Response, next: NextFunction) {
  try {
    await svc.deleteAnnouncement(req.params.id, req.user!.sub, req.user!.role);
    res.json({ success: true, data: { deleted: true } });
  } catch (e) {
    next(e);
  }
}

export async function reorderAnnouncements(req: Request, res: Response, next: NextFunction) {
  try {
    const { orderedIds } = z.object({ orderedIds: z.array(z.string()).min(1) }).parse(req.body);
    const data = await svc.reorderAnnouncements(
      req.params.mosqueId,
      orderedIds,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function bulkToggleAnnouncements(req: Request, res: Response, next: NextFunction) {
  try {
    const { ids, enabled } = z
      .object({ ids: z.array(z.string()).min(1), enabled: z.boolean() })
      .parse(req.body);
    const data = await svc.bulkToggleAnnouncements(
      req.params.mosqueId,
      ids,
      enabled,
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function uploadAnnouncementMedia(req: Request, res: Response, next: NextFunction) {
  try {
    const rawMime = (req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      res.status(400).json({
        success: false,
        error: { code: "EMPTY_FILE", message: "No image or video file received" },
      });
      return;
    }
    const data = await svc.saveUploadedMedia(
      req.params.mosqueId,
      rawMime,
      buf,
      req.user!.sub,
      req.user!.role
    );
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

// ─── Flash Messages ───────────────────────────────────────────────────────────

export async function listFlashMessages(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.listFlashMessages(req.params.mosqueId);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function createFlashMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const { content, enabled } = z
      .object({ content: z.string().min(1), enabled: z.boolean().default(true) })
      .parse(req.body);
    const data = await svc.createFlashMessage(
      req.params.mosqueId,
      content,
      enabled,
      req.user!.sub,
      req.user!.role
    );
    res.status(201).json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function updateFlashMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({ content: z.string().optional(), enabled: z.boolean().optional() })
      .parse(req.body);
    const data = await svc.updateFlashMessage(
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

export async function deleteFlashMessage(req: Request, res: Response, next: NextFunction) {
  try {
    await svc.deleteFlashMessage(req.params.id, req.user!.sub, req.user!.role);
    res.json({ success: true, data: { deleted: true } });
  } catch (e) {
    next(e);
  }
}

// ─── Events ───────────────────────────────────────────────────────────────────

export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const { upcoming } = z
      .object({
        upcoming: z
          .preprocess(
            (v) => (v === "false" || v === "0" || v === false ? false : true),
            z.boolean()
          )
          .default(true),
      })
      .parse(req.query);
    const data = await svc.listEvents(req.params.mosqueId, upcoming);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function createEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const body = eventSchema.parse(req.body);
    const data = await svc.createEvent(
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

export async function updateEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const body = eventSchema.partial().parse(req.body);
    const data = await svc.updateEvent(req.params.id, body, req.user!.sub, req.user!.role);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function deleteEvent(req: Request, res: Response, next: NextFunction) {
  try {
    await svc.deleteEvent(req.params.id, req.user!.sub, req.user!.role);
    res.json({ success: true, data: { deleted: true } });
  } catch (e) {
    next(e);
  }
}
