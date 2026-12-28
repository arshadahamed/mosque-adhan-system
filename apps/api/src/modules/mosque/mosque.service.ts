import { AppError } from "../../middleware/error.js";
import * as repo from "./mosque.repository.js";
import { getConnectedClientCount, getTotalConnectedClients, notifyMosque } from "./sse.js";
import type { Prisma, Role } from "@prisma/client";

function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// ─── Public / Listing ─────────────────────────────────────────────────────────

export async function listMosques(opts: {
  page: number;
  limit: number;
  search?: string;
  city?: string;
  countryCode?: string;
  status?: "ONLINE" | "OFFLINE";
}) {
  return repo.listMosques(opts);
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function listNearbyMosques(opts: {
  lat: number;
  lng: number;
  radiusKm: number;
  limit: number;
}) {
  const { items } = await repo.listMosques({ page: 1, limit: 250, status: "ONLINE" });
  return items
    .map((m) => ({
      ...m,
      distanceKm: Number(haversineKm(opts.lat, opts.lng, m.latitude, m.longitude).toFixed(2)),
    }))
    .filter((m) => m.distanceKm <= opts.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, opts.limit);
}

export async function getMosqueBySlug(slug: string) {
  const mosque = await repo.findMosqueBySlug(slug);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  return mosque;
}

export async function getMosqueBySlugOrId(
  slugOrId: string,
  requesterId?: string,
  requesterRole?: string
) {
  const bySlug = await repo.findMosqueBySlug(slugOrId);
  const mosque = bySlug ?? (await repo.findMosqueById(slugOrId));
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  if (!requesterId || !requesterRole) {
    const { subscription: _sub, history: _hist, ...publicSafe } = mosque as Record<string, unknown>;
    return publicSafe;
  }
  return mosque;
}

export async function getMosqueById(id: string, requesterId?: string, requesterRole?: string) {
  const mosque = await repo.findMosqueById(id);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  if (requesterId && requesterRole) await assertMosqueAccess(requesterId, id, requesterRole);
  return mosque;
}

// ─── Overview Stats & Audit Logs ──────────────────────────────────────────────

export async function getOverviewStats(requesterId: string, requesterRole: string) {
  let mosqueIds: string[] | undefined;
  if (requesterRole !== "SUPER_ADMIN") {
    const links = await repo.getUserMosqueLinks(requesterId);
    mosqueIds = links.map((l) => l.mosqueId);
  }
  const stats = await repo.getOverviewStats(mosqueIds);
  const connectedScreens = mosqueIds
    ? mosqueIds.reduce((sum, id) => sum + getConnectedClientCount(id), 0)
    : getTotalConnectedClients();
  return { ...stats, connectedScreens };
}

export async function listAuditLogs(
  requesterId: string,
  requesterRole: string,
  opts: {
    mosqueId?: string;
    entity?: string;
    actor?: string;
    from?: Date;
    to?: Date;
    limit: number;
  }
) {
  const { mosqueId, ...filters } = opts;
  if (mosqueId) {
    await assertMosqueAccess(requesterId, mosqueId, requesterRole);
    return repo.listAuditLogs({ ...filters, mosqueIds: [mosqueId] });
  }
  let mosqueIds: string[] | undefined;
  if (requesterRole !== "SUPER_ADMIN") {
    const links = await repo.getUserMosqueLinks(requesterId);
    mosqueIds = links.map((l) => l.mosqueId);
  }
  return repo.listAuditLogs({ ...filters, mosqueIds });
}

// ─── Admin: CRUD ──────────────────────────────────────────────────────────────

export async function createMosque(
  data: {
    name: string;
    slug?: string;
    address: string;
    city: string;
    zipcode: string;
    countryCode: string;
    latitude: number;
    longitude: number;
    timezone: string;
    type?: string;
    status?: string;
    phone?: string;
    email?: string;
    website?: string;
    associationName?: string;
    logoUrl?: string;
    paymentUrl?: string;
    capacityMen?: number;
    capacityWomen?: number;
    facilities?: Record<string, boolean>;
  },
  creatorUserId: string
) {
  const slug = data.slug ? slugify(data.slug) : slugify(data.name);

  const existing = await repo.findMosqueBySlug(slug);
  if (existing) throw new AppError(409, "SLUG_TAKEN", `A mosque with slug "${slug}" already exists`);

  const mosque = await repo.createMosque({
    ...data,
    slug,
    type: (data.type ?? "MOSQUE") as Prisma.MosqueCreateInput["type"],
    status: (data.status ?? "OFFLINE") as Prisma.MosqueCreateInput["status"],
    facilities: data.facilities ?? {},
    config: { create: {} },
    subscription: { create: { plan: "free", status: "active" } },
  });

  await repo.upsertMosqueUser(creatorUserId, mosque.id, "MOSQUE_ADMIN");

  return mosque;
}

export async function updateMosque(
  id: string,
  data: Prisma.MosqueUpdateInput,
  requesterId: string,
  requesterRole: string
) {
  const mosque = await repo.findMosqueById(id);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

  await assertMosqueAccess(requesterId, id, requesterRole);

  return repo.updateMosque(id, data);
}

export async function deleteMosque(id: string, requesterId: string, requesterRole: string) {
  const mosque = await repo.findMosqueById(id);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

  if (requesterRole !== "SUPER_ADMIN") {
    throw new AppError(403, "FORBIDDEN", "Only SUPER_ADMIN can delete mosques");
  }

  return repo.deleteMosque(id);
}

export async function getMosqueConfig(mosqueId: string, requesterId: string, requesterRole: string) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  return repo.getMosqueConfig(mosqueId);
}

export async function updateConfig(
  mosqueId: string,
  section: string,
  value: Record<string, unknown>,
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);

  const ALLOWED = [
    "regional",
    "calculation",
    "offsets",
    "athan",
    "iqama",
    "jumua",
    "display",
    "eid",
    "content",
    "durations",
    "landscape",
  ];
  if (!ALLOWED.includes(section)) {
    throw new AppError(400, "INVALID_SECTION", `Unknown config section: ${section}`);
  }

  // Keep Mosque.timezone synchronized whenever regional.timezone is updated
  if (section === "regional" && typeof value.timezone === "string" && value.timezone.trim()) {
    await repo.updateMosque(mosqueId, { timezone: value.timezone.trim() }).catch(() => null);
  }

  return repo.upsertMosqueConfig(mosqueId, { [section]: value as Prisma.InputJsonValue });
}

// ─── Remote Display Broadcast ─────────────────────────────────────────────────

export async function broadcastToDisplay(
  mosqueId: string,
  payload: {
    type: "config-updated" | "flash-now" | "refresh" | "play-announcement";
    message?: string;
    announcementId?: string;
  },
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const deliveredTo = notifyMosque(mosqueId, {
    type: payload.type,
    message: payload.message,
    announcementId: payload.announcementId,
    sentAt: new Date().toISOString(),
  });
  return { deliveredTo, connectedScreens: getConnectedClientCount(mosqueId), type: payload.type };
}

// ─── Staff Management CRUD ────────────────────────────────────────────────────

export async function getMosqueUsers(mosqueId: string, requesterId: string, requesterRole: string) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  return repo.getMosqueUsers(mosqueId);
}

export async function addMosqueUser(
  mosqueId: string,
  input: { userId?: string; email?: string; role: string },
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const ALLOWED_ROLES = ["MOSQUE_ADMIN", "STAFF"];
  if (!ALLOWED_ROLES.includes(input.role)) {
    throw new AppError(400, "INVALID_ROLE", "Role must be MOSQUE_ADMIN or STAFF");
  }

  let targetUserId = input.userId;
  if (!targetUserId && input.email) {
    const found = await repo.findUserByEmail(input.email);
    if (!found) {
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        `No registered user found with email "${input.email}". Ask them to register first.`
      );
    }
    targetUserId = found.id;
  }
  if (!targetUserId) {
    throw new AppError(400, "VALIDATION_ERROR", "Provide either email or userId");
  }

  await repo.promoteUserGlobalRoleIfPublic(targetUserId, input.role as Role);
  return repo.upsertMosqueUser(targetUserId, mosqueId, input.role);
}

export async function updateMosqueUserRole(
  mosqueId: string,
  targetUserId: string,
  role: string,
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const ALLOWED_ROLES = ["MOSQUE_ADMIN", "STAFF"];
  if (!ALLOWED_ROLES.includes(role)) {
    throw new AppError(400, "INVALID_ROLE", "Role must be MOSQUE_ADMIN or STAFF");
  }
  await repo.promoteUserGlobalRoleIfPublic(targetUserId, role as Role);
  return repo.upsertMosqueUser(targetUserId, mosqueId, role);
}

export async function removeMosqueUser(
  mosqueId: string,
  targetUserId: string,
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const members = await repo.getMosqueUsers(mosqueId);
  const admins = members.filter((m) => m.role === "MOSQUE_ADMIN" || m.role === "SUPER_ADMIN");
  const removingLastAdmin =
    admins.length === 1 && admins[0].userId === targetUserId && requesterRole !== "SUPER_ADMIN";
  if (removingLastAdmin) {
    throw new AppError(400, "LAST_ADMIN", "Cannot remove the only remaining Mosque Admin");
  }
  return repo.removeMosqueUser(targetUserId, mosqueId);
}

export async function transferMosqueOwnership(
  mosqueId: string,
  input: { email: string; keepSelfAsStaff?: boolean },
  requesterId: string,
  requesterRole: string
) {
  const mosque = await repo.findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

  if (requesterRole !== "SUPER_ADMIN") {
    const callerLink = await repo.findMosqueUser(requesterId, mosqueId);
    if (!callerLink || callerLink.role !== "MOSQUE_ADMIN") {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Only a Mosque Admin or Super Admin can transfer sanctuary ownership"
      );
    }
  }

  const recipient = await repo.findUserByEmail(input.email);
  if (!recipient) {
    throw new AppError(
      404,
      "USER_NOT_FOUND",
      `No registered user found with email "${input.email}". Ask them to register first.`
    );
  }

  await repo.promoteUserGlobalRoleIfPublic(recipient.id, "MOSQUE_ADMIN");
  const updatedLink = await repo.upsertMosqueUser(recipient.id, mosqueId, "MOSQUE_ADMIN");

  if (requesterId !== recipient.id && requesterRole !== "SUPER_ADMIN") {
    if (input.keepSelfAsStaff !== false) {
      await repo.upsertMosqueUser(requesterId, mosqueId, "STAFF");
    } else {
      await repo.removeMosqueUser(requesterId, mosqueId);
    }
  }

  return {
    transferredTo: { id: recipient.id, email: recipient.email },
    membership: updatedLink,
  };
}

// ─── Mosque Media Gallery CRUD ────────────────────────────────────────────────

const ALLOWED_IMAGE_KINDS = ["exterior", "interior", "logo", "gallery"];

export async function listMosqueImages(mosqueId: string) {
  return repo.listMosqueImages(mosqueId);
}

export async function addMosqueImage(
  mosqueId: string,
  data: { url: string; kind: string },
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  if (!ALLOWED_IMAGE_KINDS.includes(data.kind)) {
    throw new AppError(400, "INVALID_KIND", `Image kind must be one of: ${ALLOWED_IMAGE_KINDS.join(", ")}`);
  }
  return repo.createMosqueImage({ mosqueId, url: data.url, kind: data.kind });
}

export async function updateMosqueImage(
  mosqueId: string,
  imageId: string,
  data: { url?: string; kind?: string },
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const existing = await repo.findMosqueImage(imageId);
  if (!existing || existing.mosqueId !== mosqueId) {
    throw new AppError(404, "NOT_FOUND", "Mosque image not found");
  }
  if (data.kind && !ALLOWED_IMAGE_KINDS.includes(data.kind)) {
    throw new AppError(400, "INVALID_KIND", `Image kind must be one of: ${ALLOWED_IMAGE_KINDS.join(", ")}`);
  }
  return repo.updateMosqueImage(imageId, data);
}

export async function deleteMosqueImage(
  mosqueId: string,
  imageId: string,
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const existing = await repo.findMosqueImage(imageId);
  if (!existing || existing.mosqueId !== mosqueId) {
    throw new AppError(404, "NOT_FOUND", "Mosque image not found");
  }
  return repo.deleteMosqueImage(imageId);
}

// ─── Internal ─────────────────────────────────────────────────────────────────

async function assertMosqueAccess(userId: string, mosqueId: string, role: string) {
  if (role === "SUPER_ADMIN") return;
  const link = await repo.findMosqueUser(userId, mosqueId);
  if (!link) throw new AppError(403, "FORBIDDEN", "You do not have access to this mosque");
}
