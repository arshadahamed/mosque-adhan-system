import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { AppError } from "../../middleware/error.js";
import * as repo from "./content.repository.js";
import { findMosqueUser, findUnapprovedMosque } from "../mosque/mosque.repository.js";
import { notifyMosque } from "../mosque/sse.js";
import { notifyMosqueSubscribers } from "../engagement/notifications.service.js";
import type { Prisma } from "@prisma/client";

const MAX_TOTAL_ANNOUNCEMENTS = 50;
const MAX_ENABLED_ANNOUNCEMENTS = 15;
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const ALLOWED_MEDIA_MIMES: Record<string, { ext: string; mediaKind: "image" | "video" }> = {
  "image/jpeg": { ext: "jpg", mediaKind: "image" },
  "image/jpg": { ext: "jpg", mediaKind: "image" },
  "image/png": { ext: "png", mediaKind: "image" },
  "image/webp": { ext: "webp", mediaKind: "image" },
  "image/gif": { ext: "gif", mediaKind: "image" },
  "video/mp4": { ext: "mp4", mediaKind: "video" },
  "video/webm": { ext: "webm", mediaKind: "video" },
  "video/ogg": { ext: "ogv", mediaKind: "video" },
};

async function assertAccess(userId: string, role: string, mosqueId: string) {
  if (role === "SUPER_ADMIN") return;
  const link = await findMosqueUser(userId, mosqueId);
  if (!link) throw new AppError(403, "FORBIDDEN", "No access to this mosque");
}

// ─── Announcements ────────────────────────────────────────────────────────────

export const listAnnouncements = (mosqueId: string, publicOnly: boolean) =>
  repo.listAnnouncements(mosqueId, publicOnly);

export async function getAnnouncement(id: string) {
  const a = await repo.findAnnouncement(id);
  if (!a) throw new AppError(404, "NOT_FOUND", "Announcement not found");
  return a;
}

export async function createAnnouncement(
  mosqueId: string,
  data: {
    title: string;
    type?: string;
    subtitle?: string | null;
    content?: string | null;
    imageUrl?: string | null;
    videoUrl?: string | null;
    details?: Record<string, unknown>;
    orientation?: string;
    isEvent?: boolean;
    startsAt?: string;
    endsAt?: string;
    durationSec?: number;
    enabled?: boolean;
    onMainScreen?: boolean;
    onMobile?: boolean;
    sortOrder?: number;
  },
  userId: string,
  role: string
) {
  await assertAccess(userId, role, mosqueId);

  const total = await repo.countAnnouncements(mosqueId);
  if (total >= MAX_TOTAL_ANNOUNCEMENTS) {
    throw new AppError(
      400,
      "ANNOUNCEMENT_LIMIT",
      `Maximum ${MAX_TOTAL_ANNOUNCEMENTS} announcements per mosque reached`
    );
  }
  const willEnable = data.enabled ?? true;
  if (willEnable) {
    const enabledCount = await repo.countAnnouncements(mosqueId, true);
    if (enabledCount >= MAX_ENABLED_ANNOUNCEMENTS) {
      throw new AppError(
        400,
        "ENABLED_ANNOUNCEMENT_LIMIT",
        `Maximum ${MAX_ENABLED_ANNOUNCEMENTS} enabled announcements allowed at once`
      );
    }
  }

  const created = await repo.createAnnouncement({
    mosqueId,
    title: data.title,
    type: (data.type ?? "TEXT") as Prisma.AnnouncementUncheckedCreateInput["type"],
    subtitle: data.subtitle ?? undefined,
    content: data.content ?? undefined,
    imageUrl: data.imageUrl ?? undefined,
    videoUrl: data.videoUrl ?? undefined,
    details: (data.details ?? {}) as Prisma.InputJsonValue,
    orientation: data.orientation ?? "landscape",
    isEvent: data.isEvent ?? false,
    startsAt: data.startsAt ? new Date(data.startsAt) : undefined,
    endsAt: data.endsAt ? new Date(data.endsAt) : undefined,
    durationSec: data.durationSec ?? 30,
    enabled: willEnable,
    onMainScreen: data.onMainScreen ?? true,
    onMobile: data.onMobile ?? true,
    sortOrder: data.sortOrder ?? total,
  });

  notifyMosque(mosqueId);
  if (willEnable) {
    void notifyMosqueSubscribers({
      mosqueId,
      type: "ANNOUNCEMENT_PUBLISHED",
      title: `New Notice: ${created.title}`,
      message: created.subtitle || created.content?.slice(0, 140) || "A new mosque broadcast is live.",
      link: `/dashboard/mosques/${mosqueId}/announcements`,
      excludeUserId: userId,
    });
  }
  return created;
}

export async function updateAnnouncement(
  id: string,
  data: Record<string, unknown>,
  userId: string,
  role: string
) {
  const existing = await repo.findAnnouncement(id);
  if (!existing) throw new AppError(404, "NOT_FOUND", "Announcement not found");
  await assertAccess(userId, role, existing.mosqueId);

  if (data.enabled === true && !existing.enabled) {
    const enabledCount = await repo.countAnnouncements(existing.mosqueId, true);
    if (enabledCount >= MAX_ENABLED_ANNOUNCEMENTS) {
      throw new AppError(
        400,
        "ENABLED_ANNOUNCEMENT_LIMIT",
        `Maximum ${MAX_ENABLED_ANNOUNCEMENTS} enabled announcements allowed at once`
      );
    }
  }

  const updated = await repo.updateAnnouncement(id, data);
  notifyMosque(existing.mosqueId);
  return updated;
}

export async function deleteAnnouncement(id: string, userId: string, role: string) {
  const existing = await repo.findAnnouncement(id);
  if (!existing) throw new AppError(404, "NOT_FOUND", "Announcement not found");
  await assertAccess(userId, role, existing.mosqueId);
  const res = await repo.deleteAnnouncement(id);
  notifyMosque(existing.mosqueId);
  return res;
}

export async function reorderAnnouncements(
  mosqueId: string,
  orderedIds: string[],
  userId: string,
  role: string
) {
  await assertAccess(userId, role, mosqueId);
  await repo.reorderAnnouncements(mosqueId, orderedIds);
  notifyMosque(mosqueId);
  return { reordered: orderedIds.length };
}

export async function bulkToggleAnnouncements(
  mosqueId: string,
  ids: string[],
  enabled: boolean,
  userId: string,
  role: string
) {
  await assertAccess(userId, role, mosqueId);
  if (enabled) {
    const existingAll = await repo.listAnnouncements(mosqueId, false);
    const idSet = new Set(ids);
    const projectedEnabled = existingAll.filter((a) => (idSet.has(a.id) ? true : a.enabled)).length;
    if (projectedEnabled > MAX_ENABLED_ANNOUNCEMENTS) {
      throw new AppError(
        400,
        "ENABLED_ANNOUNCEMENT_LIMIT",
        `Cannot enable selected announcements: exceeds limit of ${MAX_ENABLED_ANNOUNCEMENTS}`
      );
    }
  }
  const { count } = await repo.bulkToggleAnnouncements(mosqueId, ids, enabled);
  notifyMosque(mosqueId);
  return { updated: count, enabled };
}

export async function saveUploadedMedia(
  mosqueId: string,
  mimeType: string,
  buffer: Buffer,
  userId: string,
  role: string
) {
  await assertAccess(userId, role, mosqueId);
  // Uploaded files can be opened by anyone with the link, so strangers must not get free hosting.
  if (await findUnapprovedMosque(mosqueId)) {
    throw new AppError(403, "AWAITING_APPROVAL", "You can upload photos and videos once your mosque is approved.");
  }

  const allowed = ALLOWED_MEDIA_MIMES[mimeType];
  if (!allowed) {
    throw new AppError(
      400,
      "UNSUPPORTED_MEDIA_TYPE",
      "Supported formats: JPG, PNG, WebP, GIF photos and MP4, WebM, OGG videos"
    );
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new AppError(400, "FILE_TOO_LARGE", "Maximum media file size is 50 MB");
  }

  const safeMosqueDir = mosqueId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeMosqueDir) {
    throw new AppError(400, "INVALID_MOSQUE", "Invalid mosque identifier");
  }

  const filename = `${crypto.randomUUID()}.${allowed.ext}`;
  const targetDir = path.resolve(process.cwd(), "uploads", safeMosqueDir);
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, filename), buffer);

  return {
    url: `/api/v1/uploads/${safeMosqueDir}/${filename}`,
    mediaKind: allowed.mediaKind,
    mimeType,
    sizeBytes: buffer.length,
  };
}

// ─── Flash Messages ───────────────────────────────────────────────────────────

export const listFlashMessages = (mosqueId: string) => repo.listFlashMessages(mosqueId);

export async function createFlashMessage(
  mosqueId: string,
  content: string,
  enabled: boolean,
  userId: string,
  role: string
) {
  await assertAccess(userId, role, mosqueId);
  const created = await repo.createFlashMessage({ mosqueId, content, enabled });
  notifyMosque(mosqueId);
  if (created.enabled) {
    void notifyMosqueSubscribers({
      mosqueId,
      type: "FLASH_MESSAGE_PUBLISHED",
      title: "New Sanctuary Flash Alert",
      message: created.content.slice(0, 140),
      link: `/dashboard/mosques/${mosqueId}/flash-messages`,
      excludeUserId: userId,
    });
  }
  return created;
}

export async function updateFlashMessage(
  id: string,
  data: { content?: string; enabled?: boolean },
  userId: string,
  role: string
) {
  const existing = await repo.findFlashMessage(id);
  if (!existing) throw new AppError(404, "NOT_FOUND", "Flash message not found");
  await assertAccess(userId, role, existing.mosqueId);
  const updated = await repo.updateFlashMessage(id, data);
  notifyMosque(existing.mosqueId);
  return updated;
}

export async function deleteFlashMessage(id: string, userId: string, role: string) {
  const existing = await repo.findFlashMessage(id);
  if (!existing) throw new AppError(404, "NOT_FOUND", "Flash message not found");
  await assertAccess(userId, role, existing.mosqueId);
  const res = await repo.deleteFlashMessage(id);
  notifyMosque(existing.mosqueId);
  return res;
}

// ─── Events ───────────────────────────────────────────────────────────────────

export const listEvents = (mosqueId: string, upcoming: boolean) =>
  repo.listEvents(mosqueId, upcoming ? new Date() : undefined);

export async function getEvent(id: string) {
  const e = await repo.findEvent(id);
  if (!e) throw new AppError(404, "NOT_FOUND", "Event not found");
  return e;
}

export async function createEvent(
  mosqueId: string,
  data: {
    title: string;
    description?: string;
    category?: string;
    startsAt: string;
    endsAt?: string;
    location?: string;
    imageUrl?: string;
  },
  userId: string,
  role: string
) {
  await assertAccess(userId, role, mosqueId);
  const created = await repo.createEvent({
    mosqueId,
    title: data.title,
    description: data.description,
    category: data.category,
    startsAt: new Date(data.startsAt),
    endsAt: data.endsAt ? new Date(data.endsAt) : undefined,
    location: data.location,
    imageUrl: data.imageUrl,
  });
  void notifyMosqueSubscribers({
    mosqueId,
    type: "EVENT_SCHEDULED",
    title: `Upcoming Event: ${created.title}`,
    message: created.location
      ? `${new Date(created.startsAt).toLocaleDateString()} · ${created.location}`
      : new Date(created.startsAt).toLocaleDateString(),
    link: `/dashboard/mosques/${mosqueId}/events`,
    excludeUserId: userId,
  });
  return created;
}

export async function updateEvent(
  id: string,
  data: Record<string, unknown>,
  userId: string,
  role: string
) {
  const existing = await repo.findEvent(id);
  if (!existing) throw new AppError(404, "NOT_FOUND", "Event not found");
  await assertAccess(userId, role, existing.mosqueId);
  return repo.updateEvent(id, data);
}

export async function deleteEvent(id: string, userId: string, role: string) {
  const existing = await repo.findEvent(id);
  if (!existing) throw new AppError(404, "NOT_FOUND", "Event not found");
  await assertAccess(userId, role, existing.mosqueId);
  return repo.deleteEvent(id);
}
