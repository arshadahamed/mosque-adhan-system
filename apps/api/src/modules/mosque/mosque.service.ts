import { AppError } from "../../middleware/error.js";
import * as repo from "./mosque.repository.js";
import { getConnectedClientCount, getTotalConnectedClients, notifyMosque } from "./sse.js";
import type { Prisma, Role } from "@prisma/client";
import { getMosqueLocalDate, toDateKey } from "../../lib/local-date.js";
import { notifyMosqueSubscribers, notifyPeople } from "../engagement/notifications.service.js";
import {
  RESERVED_SLUGS,
  approvalOf,
  missingPhotos,
  photosIn,
  storedApproval,
  type Approval,
  type PhotoKind,
} from "./approval.js";
import { setupCode } from "./setup-code.js";
import {
  foldIqamahChanges,
  normaliseIqamahChanges,
  normaliseRota,
  readIqamahChanges,
  type FridayEntry,
  type IqamahChange,
} from "./upcoming.js";

function slugify(name: string) {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Adds the approval state the pages need and leaves out the row it is stored in. */
function withApproval<T extends { subscription?: { status?: string } | null }>(mosque: T) {
  const { subscription: _sub, ...rest } = mosque;
  return { ...rest, approval: approvalOf(mosque) };
}

// ─── Public / Listing ─────────────────────────────────────────────────────────

export async function listMosques(opts: {
  page: number;
  limit: number;
  search?: string;
  city?: string;
  countryCode?: string;
  status?: "ONLINE" | "OFFLINE";
  /** Set to list the mosques this person looks after instead of the public ones. */
  mineFor?: { id: string; role: string };
}) {
  const { mineFor, ...filters } = opts;
  const scope = mineFor && (mineFor.role === "SUPER_ADMIN" ? "all" : { memberId: mineFor.id });
  const { items, total } = await repo.listMosques({ ...filters, scope });
  return { items: items.map(withApproval), total };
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
    .map(withApproval)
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
  const mosque = await repo.findMosqueByIdOrSlug(slugOrId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  const { history, ...publicSafe } = withApproval(mosque);
  if (!requesterId || !requesterRole) return publicSafe;
  // Only its own team and site administrators get this far with a mosque that is waiting.
  const setup = publicSafe.approval === "pending" ? { setupCode: setupCode(mosque.id) } : {};
  return { ...publicSafe, history, ...setup };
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
  const [stats, timetableGaps] = await Promise.all([
    repo.getOverviewStats(mosqueIds),
    getTimetableGaps(mosqueIds),
  ]);
  const connectedScreens = mosqueIds
    ? mosqueIds.reduce((sum, id) => sum + getConnectedClientCount(id), 0)
    : getTotalConnectedClients();
  return { ...stats, connectedScreens, timetableGaps };
}

/** Mosques with no timetable for this year or, from November, for the year about to start. */
async function getTimetableGaps(mosqueIds?: string[]) {
  const now = new Date();
  const year = now.getUTCFullYear();
  const needed = now.getUTCMonth() >= 10 ? [year, year + 1] : [year];
  const mosques = await repo.findMosquesWithScheduleYears(needed, mosqueIds);
  return mosques.flatMap((m) => {
    const have = new Set((m.schedules ?? []).map((s) => s.year));
    const missing = needed.find((y) => !have.has(y));
    return missing ? [{ mosqueId: m.id, name: m.name, year: missing }] : [];
  });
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
  creator: { id: string; role: string }
) {
  // Anyone may add a mosque. Only those who approve mosques themselves skip the photos and the approval.
  const trusted = creator.role === "SUPER_ADMIN";
  if (!trusted && (await repo.countUnapprovedMosques(creator.id)) >= MAX_WAITING) throw tooManyWaiting();

  const mosque = await repo.createMosque({
    ...data,
    slug: await chooseSlug(data),
    type: (data.type ?? "MOSQUE") as Prisma.MosqueCreateInput["type"],
    status: ((trusted && data.status) || "OFFLINE") as Prisma.MosqueCreateInput["status"],
    facilities: data.facilities ?? {},
    config: { create: {} },
    subscription: { create: { plan: "free", status: storedApproval(trusted ? "approved" : "pending") } },
  });

  await repo.upsertMosqueUser(creator.id, mosque.id, "MOSQUE_ADMIN");
  // Requests sent together all pass the check above, so count again now that this one is saved.
  if (!trusted && (await repo.countUnapprovedMosques(creator.id)) > MAX_WAITING) {
    await repo.deleteMosque(mosque.id);
    throw tooManyWaiting();
  }
  await repo.raiseToMosqueAdmin(creator.id);
  return withApproval(mosque);
}

/** How many unapproved mosques one account can have, so nobody can flood the waiting list. */
const MAX_WAITING = 3;

const tooManyWaiting = () =>
  new AppError(
    409,
    "TOO_MANY_WAITING",
    `You already have ${MAX_WAITING} mosques waiting. You can add another once one is approved.`
  );

/** The address as it will be saved. The rules are for that one, not for what was typed. */
async function checkedSlug(typed: string, ownId?: string): Promise<string> {
  const slug = slugify(typed);
  if (!slug) throw new AppError(400, "INVALID_SLUG", "Use letters or numbers in the page address.");
  if (RESERVED_SLUGS.has(slug)) {
    throw new AppError(400, "INVALID_SLUG", `The page address "${slug}" is used by the site. Choose another one.`);
  }
  const owner = await repo.findMosqueByIdOrSlug(slug);
  if (owner && owner.id !== ownId) {
    throw new AppError(409, "SLUG_TAKEN", `The page address "${slug}" is already used. Choose another one.`);
  }
  return slug;
}

async function chooseSlug(data: { slug?: string; name: string; city: string }): Promise<string> {
  if (data.slug) return checkedSlug(data.slug);

  // Many mosques share a name, and some names have no Latin letters at all.
  const city = slugify(data.city);
  const base = slugify(data.name) || city || "mosque";
  const taken = new Set([...RESERVED_SLUGS, ...(await repo.findSlugsStartingWith(base))]);
  if (!taken.has(base)) return base;
  const withCity = city && city !== base ? `${base}-${city}` : base;
  if (!taken.has(withCity)) return withCity;
  let n = 2;
  while (taken.has(`${withCity}-${n}`)) n++;
  return `${withCity}-${n}`;
}

// ─── Approval ─────────────────────────────────────────────────────────────────

const mosqueAdminPage = (id: string) => `/dashboard/mosques/${id}`;

async function tellSiteAdmins(mosque: { id: string; name: string; city: string; countryCode: string }) {
  await notifyPeople(await repo.findSiteAdmins(), {
    type: "MOSQUE_WAITING",
    title: `${mosque.name} is waiting for your approval`,
    message: `Its photos are in. It is in ${mosque.city}, ${mosque.countryCode}, and the public cannot see it until you approve it.`,
    link: mosqueAdminPage(mosque.id),
    mosqueId: mosque.id,
    email: "Check this mosque",
  });
}

async function tellMosqueAdmins(mosqueId: string, notice: { type: string; title: string; message: string }) {
  const team = await repo.getMosqueUsers(mosqueId);
  await notifyPeople(
    team.filter((m) => m.role === "MOSQUE_ADMIN").map((m) => m.user),
    { ...notice, link: mosqueAdminPage(mosqueId), mosqueId, email: "Open your mosque" }
  );
}

/** The ones with all their photos first, because only those can be approved. */
export async function listPendingMosques() {
  const waiting = (await repo.listPendingMosques()).map(({ users, images, ...mosque }) => ({
    ...mosque,
    photos: photosIn(images),
    requestedBy: users[0]?.user ?? null,
  }));
  const isReady = (m: (typeof waiting)[number]) => missingPhotos(m.photos).length === 0;
  return [...waiting.filter(isReady), ...waiting.filter((m) => !isReady(m))];
}

async function findForDecision(id: string) {
  const mosque = await repo.findMosqueById(id);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  return mosque;
}

const saveApproval = async (id: string, approval: Approval, data: Prisma.MosqueUpdateInput = {}) =>
  withApproval(
    await repo.updateMosque(id, { ...data, subscription: { update: { status: storedApproval(approval) } } })
  );

async function assertPhotosAreIn(mosqueId: string) {
  const missing = missingPhotos(photosIn(await repo.listApprovalPhotos(mosqueId)));
  if (missing.length > 0) {
    throw new AppError(409, "PHOTOS_MISSING", `Photos are still missing: ${missing.join("; ")}.`);
  }
}

export async function approveMosque(id: string) {
  const mosque = await findForDecision(id);
  if (approvalOf(mosque) === "approved") return withApproval(mosque);
  await assertPhotosAreIn(id);
  const approved = await saveApproval(id, "approved", { status: "ONLINE" });
  await tellMosqueAdmins(id, {
    type: "MOSQUE_APPROVED",
    title: `${mosque.name} is approved`,
    message: "It is online now. You can open its screen on your TV and share its page.",
  });
  return approved;
}

export async function declineMosque(id: string, reason: string) {
  const mosque = await findForDecision(id);
  if (approvalOf(mosque) === "approved") {
    throw new AppError(409, "ALREADY_APPROVED", "This mosque is already approved. Take it offline or delete it instead.");
  }
  const declined = await saveApproval(id, "declined");
  await tellMosqueAdmins(id, {
    type: "MOSQUE_DECLINED",
    title: `${mosque.name} is not approved yet`,
    message: `${reason} You can correct the details or the photos, then ask again.`,
  });
  return declined;
}

export async function requestApproval(id: string, requesterId: string, requesterRole: string) {
  const mosque = await findForDecision(id);
  await assertMosqueAccess(requesterId, id, requesterRole);
  if (approvalOf(mosque) !== "declined") return withApproval(mosque);
  await assertPhotosAreIn(id);
  const pending = await saveApproval(id, "pending");
  await tellSiteAdmins(mosque);
  return pending;
}

/** The website makes photos smaller than this before it sends them. They are kept in the database. */
export const MAX_PHOTO_BYTES = 600_000;
const JPEG_URL = "data:image/jpeg;base64,";
const isJpeg = (file: unknown): file is Buffer =>
  Buffer.isBuffer(file) && file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff;

export async function listApprovalPhotos(mosqueId: string, requesterId: string, requesterRole: string) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  return photosIn(await repo.listApprovalPhotos(mosqueId));
}

export async function getApprovalPhoto(
  mosqueId: string,
  kind: PhotoKind,
  requesterId: string,
  requesterRole: string
): Promise<Buffer> {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const photo = await repo.findApprovalPhoto(mosqueId, kind);
  if (!photo) throw new AppError(404, "NOT_FOUND", "This photo has not been sent yet");
  return Buffer.from(photo.url.slice(JPEG_URL.length), "base64");
}

export async function saveApprovalPhoto(
  mosqueId: string,
  kind: PhotoKind,
  file: unknown,
  requesterId: string,
  requesterRole: string
) {
  const mosque = await findForDecision(mosqueId);
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const approval = approvalOf(mosque);
  if (approval === "approved") {
    throw new AppError(409, "ALREADY_APPROVED", "This mosque is already approved. Its photos stay as they are.");
  }
  if (!isJpeg(file)) throw new AppError(400, "NOT_A_PHOTO", "Send the photo as a JPEG file.");

  const { before, after } = await repo.saveApprovalPhoto(mosqueId, kind, JPEG_URL + file.toString("base64"));
  const photos = photosIn(after);
  const wasTheLast = missingPhotos(photosIn(before)).length > 0 && missingPhotos(photos).length === 0;
  if (wasTheLast && approval === "pending") await tellSiteAdmins(mosque);
  return photos;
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

  if (data.status && data.status !== mosque.status && approvalOf(mosque) !== "approved") {
    throw new AppError(409, "AWAITING_APPROVAL", "This mosque goes online when a site administrator approves it.");
  }

  const changes = { ...data };
  if (typeof data.slug === "string" && data.slug !== mosque.slug) changes.slug = await checkedSlug(data.slug, id);

  return withApproval(await repo.updateMosque(id, changes));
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
  const [config, today] = await Promise.all([repo.getMosqueConfig(mosqueId), localToday(mosqueId)]);
  if (!config) return config;
  // Changes that have already started are part of the normal rules as far as an editor is concerned.
  return { ...config, iqama: foldIqamahChanges(asSection(config.iqama), today) };
}

const asSection = (value: unknown) => (value ?? {}) as Record<string, unknown>;

async function localToday(mosqueId: string): Promise<string> {
  const mosque = await repo.findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");
  return toDateKey(getMosqueLocalDate(mosque.timezone));
}

const PRAYER_LABEL = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" };

export async function setIqamahChanges(
  mosqueId: string,
  changes: IqamahChange[],
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const today = await localToday(mosqueId);
  const current = asSection((await repo.getMosqueConfig(mosqueId))?.iqama);
  const before = new Set(readIqamahChanges(current).map((c) => JSON.stringify(c)));
  const base = foldIqamahChanges(current, today);
  const next = foldIqamahChanges({ ...base, changes: normaliseIqamahChanges(changes) }, today);
  await repo.upsertMosqueConfig(mosqueId, { iqama: next as Prisma.InputJsonValue });

  const added = readIqamahChanges(next).filter((c) => !before.has(JSON.stringify(c)));
  if (added.length > 0) {
    const mosque = await repo.findMosqueById(mosqueId);
    void notifyMosqueSubscribers({
      mosqueId,
      type: "IQAMAH_CHANGE",
      title: `${mosque?.name}: iqamah change`,
      message: added
        .slice(0, 5)
        .map((c) => {
          const day = new Date(`${c.from}T00:00:00Z`).toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          });
          const when = c.mode === "fixed" ? `at ${c.value}` : `${c.value} minutes after adhan`;
          return `${PRAYER_LABEL[c.prayer]} iqamah ${when} from ${day}.`;
        })
        .join(" "),
      link: `/mosques/${mosque?.slug}/mobile`,
      excludeUserId: requesterId,
    });
  }
  return { changes: readIqamahChanges(next) };
}

export async function setFridayRota(
  mosqueId: string,
  rota: FridayEntry[],
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAccess(requesterId, mosqueId, requesterRole);
  const today = await localToday(mosqueId);
  const current = asSection((await repo.getMosqueConfig(mosqueId))?.jumua);
  const next = { ...current, rota: normaliseRota(rota, today) };
  await repo.upsertMosqueConfig(mosqueId, { jumua: next as Prisma.InputJsonValue });
  return { rota: next.rota };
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

  // Dated entries are edited on their own page; saving the settings page must not drop them.
  let next = value;
  if (section === "iqama" && value.changes === undefined) {
    const today = await localToday(mosqueId);
    const stored = asSection((await repo.getMosqueConfig(mosqueId))?.iqama);
    const future = readIqamahChanges(stored).filter((c) => c.from > today);
    if (future.length > 0) next = { ...value, changes: future };
  }
  if (section === "jumua" && value.rota === undefined) {
    const { rota } = asSection((await repo.getMosqueConfig(mosqueId))?.jumua);
    if (rota) next = { ...value, rota };
  }

  return repo.upsertMosqueConfig(mosqueId, { [section]: next as Prisma.InputJsonValue });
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
  await assertMosqueAdmin(requesterId, mosqueId, requesterRole);
  return repo.getMosqueUsers(mosqueId);
}

export async function addMosqueUser(
  mosqueId: string,
  input: { userId?: string; email?: string; role: string },
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAdmin(requesterId, mosqueId, requesterRole);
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

  await assertAdminsMayChange(mosqueId, targetUserId, input.role, requesterRole);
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
  await assertMosqueAdmin(requesterId, mosqueId, requesterRole);
  const ALLOWED_ROLES = ["MOSQUE_ADMIN", "STAFF"];
  if (!ALLOWED_ROLES.includes(role)) {
    throw new AppError(400, "INVALID_ROLE", "Role must be MOSQUE_ADMIN or STAFF");
  }
  await assertAdminsMayChange(mosqueId, targetUserId, role, requesterRole);
  await repo.promoteUserGlobalRoleIfPublic(targetUserId, role as Role);
  return repo.upsertMosqueUser(targetUserId, mosqueId, role);
}

export async function removeMosqueUser(
  mosqueId: string,
  targetUserId: string,
  requesterId: string,
  requesterRole: string
) {
  await assertMosqueAdmin(requesterId, mosqueId, requesterRole);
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

  await assertAdminsMayChange(mosqueId, recipient.id, "MOSQUE_ADMIN", requesterRole);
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

/** Staff access is decided by the role on this mosque; being an admin of another one does not count. */
async function assertMosqueAdmin(userId: string, mosqueId: string, role: string) {
  if (role === "SUPER_ADMIN") return;
  const link = await repo.findMosqueUser(userId, mosqueId);
  if (link?.role !== "MOSQUE_ADMIN") {
    throw new AppError(403, "FORBIDDEN", "Only an admin of this mosque can manage its staff");
  }
}

/**
 * Until a mosque is approved, its only admin is the person who added it. Otherwise they could pass
 * it on to add more than MAX_WAITING, or use up somebody else's places.
 */
async function assertAdminsMayChange(mosqueId: string, userId: string, newRole: string, requesterRole: string) {
  if (requesterRole === "SUPER_ADMIN" || !(await repo.findUnapprovedMosque(mosqueId))) return;
  const link = await repo.findMosqueUser(userId, mosqueId);
  if (newRole === "MOSQUE_ADMIN" || link?.role === "MOSQUE_ADMIN") {
    throw new AppError(409, "AWAITING_APPROVAL", "You can change who the admins are once this mosque is approved.");
  }
}
