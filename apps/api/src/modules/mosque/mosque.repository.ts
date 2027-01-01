import { prisma } from "../../config/db.js";
import type { Prisma, Role } from "@prisma/client";
import {
  WHERE_APPROVAL_PHOTO,
  WHERE_APPROVED,
  WHERE_GALLERY_PICTURE,
  WHERE_PENDING,
  WHERE_UNAPPROVED,
  approvalOf,
  isApprovalPhoto,
  storedPhotoKind,
  type PhotoKind,
} from "./approval.js";

export const MOSQUE_PUBLIC_SELECT = {
  id: true,
  slug: true,
  name: true,
  type: true,
  address: true,
  city: true,
  zipcode: true,
  countryCode: true,
  latitude: true,
  longitude: true,
  timezone: true,
  phone: true,
  email: true,
  website: true,
  logoUrl: true,
  paymentUrl: true,
  showOnMap: true,
  status: true,
  facilities: true,
  capacityMen: true,
  capacityWomen: true,
  associationName: true,
  createdAt: true,
  updatedAt: true,
  config: true,
  subscription: { select: { status: true } },
} as const;

export async function listMosques(opts: {
  page: number;
  limit: number;
  search?: string;
  city?: string;
  countryCode?: string;
  status?: "ONLINE" | "OFFLINE";
  /** Leave out for the public list. "all" and a member's own list include mosques still waiting for approval. */
  scope?: "all" | { memberId: string };
}) {
  const { page, limit, search, city, countryCode, status, scope } = opts;
  const where: Prisma.MosqueWhereInput = {};
  if (!scope) where.AND = [WHERE_APPROVED];
  else if (scope !== "all") where.users = { some: { userId: scope.memberId } };

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { city: { contains: search, mode: "insensitive" } },
      { address: { contains: search, mode: "insensitive" } },
    ];
  }
  if (city) where.city = { equals: city, mode: "insensitive" };
  if (countryCode) where.countryCode = countryCode.toUpperCase();
  if (status) where.status = status;

  const [items, total] = await prisma.$transaction([
    prisma.mosque.findMany({
      where,
      select: MOSQUE_PUBLIC_SELECT,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { name: "asc" },
    }),
    prisma.mosque.count({ where }),
  ]);

  return { items, total };
}

export const findMosqueBySlug = (slug: string) =>
  prisma.mosque.findUnique({
    where: { slug },
    include: { config: true, subscription: true },
  });

export const findMosqueById = (id: string) =>
  prisma.mosque.findUnique({
    where: { id },
    include: { config: true, subscription: true },
  });

/** An id always wins: a mosque's page address must never stand in for another mosque's id. */
export const findMosqueByIdOrSlug = async (idOrSlug: string) =>
  (await findMosqueById(idOrSlug)) ?? (await findMosqueBySlug(idOrSlug));

export const createMosque = (data: Prisma.MosqueCreateInput) =>
  prisma.mosque.create({ data, include: { config: true, subscription: true } });

export const updateMosque = (id: string, data: Prisma.MosqueUpdateInput) =>
  prisma.mosque.update({ where: { id }, data, include: { config: true, subscription: true } });

export const deleteMosque = (id: string) => prisma.mosque.delete({ where: { id } });

/** Page addresses already in use that start with `base`. */
export const findSlugsStartingWith = async (base: string) =>
  (await prisma.mosque.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((m) => m.slug);

// ─── Approval ─────────────────────────────────────────────────────────────────

/** The mosque an address means, chosen as in findMosqueByIdOrSlug, if it is not approved. */
export async function findUnapprovedMosque(idOrSlug: string) {
  const found = await prisma.mosque.findMany({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true, subscription: { select: { status: true } } },
  });
  const mosque = found.find((m) => m.id === idOrSlug) ?? found[0];
  return mosque && approvalOf(mosque) !== "approved" ? mosque : null;
}

/** The mosque an address means, if it must look to this person as if it does not exist. */
export async function findHiddenMosque(idOrSlug: string, user?: { id: string; role: string }) {
  const mosque = await findUnapprovedMosque(idOrSlug);
  if (!mosque || user?.role === "SUPER_ADMIN") return null;
  return user && (await findMosqueUser(user.id, mosque.id)) ? null : mosque;
}

export const listPendingMosques = () =>
  prisma.mosque.findMany({
    where: WHERE_PENDING,
    select: {
      id: true,
      name: true,
      type: true,
      address: true,
      city: true,
      zipcode: true,
      countryCode: true,
      latitude: true,
      longitude: true,
      phone: true,
      email: true,
      website: true,
      associationName: true,
      createdAt: true,
      images: { where: WHERE_APPROVAL_PHOTO, select: { id: true, kind: true } },
      users: {
        where: { role: "MOSQUE_ADMIN" },
        take: 1,
        select: { user: { select: { email: true, firstName: true, lastName: true, emailVerified: true } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });

export const countUnapprovedMosques = (userId: string) =>
  prisma.mosqueUser.count({ where: { userId, role: "MOSQUE_ADMIN", mosque: WHERE_UNAPPROVED } });

export const findSiteAdmins = () =>
  prisma.user.findMany({ where: { role: "SUPER_ADMIN", status: "active" }, select: { id: true, email: true } });

const approvalPhotosOf = (db: Prisma.TransactionClient, mosqueId: string) =>
  db.mosqueImage.findMany({ where: { mosqueId, ...WHERE_APPROVAL_PHOTO }, select: { id: true, kind: true } });

/** Which photos are in, without the pictures themselves: those are large. */
export const listApprovalPhotos = (mosqueId: string) => approvalPhotosOf(prisma, mosqueId);

export const findApprovalPhoto = (mosqueId: string, kind: PhotoKind) =>
  prisma.mosqueImage.findFirst({ where: { mosqueId, kind: storedPhotoKind(kind) } });

/** Puts a photo in its place. Returns which photos there were before and which there are now. */
export const saveApprovalPhoto = (mosqueId: string, photo: PhotoKind, url: string) =>
  prisma.$transaction(
    async (tx) => {
      // Until this is done, other photos of the same mosque wait here. So only one can be the last.
      await tx.mosque.update({ where: { id: mosqueId }, data: { updatedAt: new Date() }, select: { id: true } });
      const before = await approvalPhotosOf(tx, mosqueId);
      const kind = storedPhotoKind(photo);
      await tx.mosqueImage.deleteMany({ where: { mosqueId, kind } });
      const saved = await tx.mosqueImage.create({ data: { mosqueId, kind, url }, select: { id: true, kind: true } });
      return { before, after: [...before.filter((image) => image.kind !== kind), saved] };
    },
    { maxWait: 20_000, timeout: 20_000 }
  );

export const getMosqueConfig = (mosqueId: string) =>
  prisma.mosqueConfig.findUnique({ where: { mosqueId } });

export const upsertMosqueConfig = (mosqueId: string, data: Prisma.MosqueConfigUpdateInput) =>
  prisma.mosqueConfig.upsert({
    where: { mosqueId },
    create: { mosqueId, ...(data as object) } as Prisma.MosqueConfigUncheckedCreateInput,
    update: data,
  });

// ─── Staff / MosqueUser ───────────────────────────────────────────────────────

export const findUserByEmail = (email: string) =>
  prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
  });

export const findUserById = (id: string) =>
  prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
  });

export const promoteUserGlobalRoleIfPublic = async (userId: string, newRole: Role) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (user && user.role === "PUBLIC") {
    await prisma.user.update({ where: { id: userId }, data: { role: newRole } });
  }
};

/** Someone who adds a mosque becomes a mosque admin; what they can change is still checked per mosque. */
export const raiseToMosqueAdmin = (userId: string) =>
  prisma.user.updateMany({
    where: { id: userId, role: { in: ["PUBLIC", "STAFF"] } },
    data: { role: "MOSQUE_ADMIN" },
  });

export const getUserMosqueLinks = (userId: string) =>
  prisma.mosqueUser.findMany({ where: { userId }, select: { mosqueId: true, role: true } });

export const getMosqueUsers = (mosqueId: string) =>
  prisma.mosqueUser.findMany({
    where: { mosqueId },
    include: {
      user: { select: { id: true, email: true, firstName: true, lastName: true, role: true } },
    },
  });

export const findMosqueUser = (userId: string, mosqueId: string) =>
  prisma.mosqueUser.findUnique({ where: { userId_mosqueId: { userId, mosqueId } } });

export const upsertMosqueUser = (userId: string, mosqueId: string, role: string) =>
  prisma.mosqueUser.upsert({
    where: { userId_mosqueId: { userId, mosqueId } },
    create: { userId, mosqueId, role: role as Role },
    update: { role: role as Role },
    include: {
      user: { select: { id: true, email: true, firstName: true, lastName: true, role: true } },
    },
  });

export const removeMosqueUser = (userId: string, mosqueId: string) =>
  prisma.mosqueUser.delete({ where: { userId_mosqueId: { userId, mosqueId } } }).catch(() => null);

// ─── Mosque Media Gallery (MosqueImage) ───────────────────────────────────────

export const listMosqueImages = (mosqueId: string) =>
  prisma.mosqueImage.findMany({ where: { mosqueId, ...WHERE_GALLERY_PICTURE } });

export const findMosqueImage = async (id: string) => {
  const image = await prisma.mosqueImage.findUnique({ where: { id } });
  return image && !isApprovalPhoto(image.kind) ? image : null;
};

export const createMosqueImage = (data: { mosqueId: string; url: string; kind: string }) =>
  prisma.mosqueImage.create({ data });

export const updateMosqueImage = (id: string, data: { url?: string; kind?: string }) =>
  prisma.mosqueImage.update({ where: { id }, data });

export const deleteMosqueImage = (id: string) =>
  prisma.mosqueImage.delete({ where: { id } });

// ─── Analytics & Audit Logs ───────────────────────────────────────────────────

export const findMosquesWithScheduleYears = (years: number[], mosqueIds?: string[]) =>
  prisma.mosque.findMany({
    where: mosqueIds ? { id: { in: mosqueIds } } : {},
    select: {
      id: true,
      name: true,
      schedules: { where: { year: { in: years }, days: { some: {} } }, select: { year: true } },
    },
    orderBy: { name: "asc" },
  });

export async function getOverviewStats(mosqueIds?: string[]) {
  const mosqueFilter = mosqueIds ? { id: { in: mosqueIds } } : {};
  const relFilter = mosqueIds ? { mosqueId: { in: mosqueIds } } : {};
  const auditFilter = mosqueIds ? { entityId: { in: mosqueIds } } : {};

  const [
    totalMosques,
    onlineMosques,
    totalAnnouncements,
    enabledAnnouncements,
    activeFlashMessages,
    upcomingEvents,
    totalImages,
    scheduledYears,
    recentAuditLogs,
  ] = await Promise.all([
    prisma.mosque.count({ where: mosqueFilter }),
    prisma.mosque.count({ where: { ...mosqueFilter, status: "ONLINE" } }),
    prisma.announcement.count({ where: relFilter }),
    prisma.announcement.count({ where: { ...relFilter, enabled: true } }),
    prisma.flashMessage.count({ where: { ...relFilter, enabled: true } }),
    prisma.event.count({ where: { ...relFilter, startsAt: { gte: new Date() } } }),
    prisma.mosqueImage.count({ where: { ...relFilter, ...WHERE_GALLERY_PICTURE } }),
    prisma.prayerSchedule.count({ where: relFilter }),
    prisma.auditLog.findMany({
      where: auditFilter,
      orderBy: { createdAt: "desc" },
      take: 12,
      include: {
        actor: { select: { id: true, email: true, firstName: true, lastName: true, role: true } },
      },
    }),
  ]);

  return {
    totalMosques,
    onlineMosques,
    offlineMosques: totalMosques - onlineMosques,
    totalAnnouncements,
    enabledAnnouncements,
    activeFlashMessages,
    upcomingEvents,
    totalImages,
    scheduledYears,
    recentAuditLogs,
  };
}

export const listAuditLogs = (opts: {
  mosqueIds?: string[];
  entity?: string;
  actor?: string;
  from?: Date;
  to?: Date;
  limit: number;
}) =>
  prisma.auditLog.findMany({
    where: {
      ...(opts.mosqueIds ? { entityId: { in: opts.mosqueIds } } : {}),
      ...(opts.entity ? { entity: opts.entity } : {}),
      ...(opts.actor
        ? { actor: { email: { contains: opts.actor, mode: "insensitive" as const } } }
        : {}),
      ...(opts.from || opts.to
        ? {
            createdAt: {
              ...(opts.from ? { gte: opts.from } : {}),
              ...(opts.to ? { lte: opts.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: opts.limit,
    include: {
      actor: { select: { id: true, email: true, firstName: true, lastName: true, role: true } },
    },
  });
