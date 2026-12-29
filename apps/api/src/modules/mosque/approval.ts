import type { Prisma } from "@prisma/client";

/**
 * Whether the site administrators have let a mosque go public.
 *
 * It is kept in the status text of the mosque's subscription, which every database already has.
 * It is not the same as "offline": an offline mosque is still listed, while an unapproved one looks
 * to everybody except its own team as if it does not exist.
 */
export type Approval = "approved" | "pending" | "declined";

const STORED = { approved: "active", pending: "pending_approval", declined: "declined" } as const;
const UNAPPROVED: string[] = [STORED.pending, STORED.declined];

export const storedApproval = (approval: Approval): string => STORED[approval];

export function approvalOf(mosque: { subscription?: { status?: string } | null }): Approval {
  const status = mosque.subscription?.status;
  if (status === STORED.pending) return "pending";
  return status === STORED.declined ? "declined" : "approved";
}

export const WHERE_UNAPPROVED: Prisma.MosqueWhereInput = {
  subscription: { is: { status: { in: UNAPPROVED } } },
};

export const WHERE_PENDING: Prisma.MosqueWhereInput = {
  subscription: { is: { status: STORED.pending } },
};

export const WHERE_APPROVED: Prisma.MosqueWhereInput = {
  OR: [{ subscription: { is: null } }, { subscription: { is: { status: { notIn: UNAPPROVED } } } }],
};

// ─── Photos ───────────────────────────────────────────────────────────────────

/** What a site administrator needs to see before a mosque goes public. */
export const PHOTO_KINDS = ["outside", "inside", "screen"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

const PHOTO_NAMES: Record<PhotoKind, string> = {
  outside: "outside of the mosque",
  inside: "inside, where the display is",
  screen: "the TV with this app on it",
};

/** They are kept among the mosque's pictures, marked so that the gallery can leave them out. */
const PHOTO_MARK = "approval_";
export const storedPhotoKind = (kind: PhotoKind) => PHOTO_MARK + kind;
export const isApprovalPhoto = (storedKind: string) => storedKind.startsWith(PHOTO_MARK);
export const WHERE_APPROVAL_PHOTO = { kind: { startsWith: PHOTO_MARK } } satisfies Prisma.MosqueImageWhereInput;
export const WHERE_GALLERY_PICTURE = { NOT: WHERE_APPROVAL_PHOTO } satisfies Prisma.MosqueImageWhereInput;

/** The id of each photo, or null while it is missing. */
export function photosIn(images: { id: string; kind: string }[]): Record<PhotoKind, string | null> {
  const idOf = (kind: PhotoKind) => images.find((i) => i.kind === storedPhotoKind(kind))?.id ?? null;
  return { outside: idOf("outside"), inside: idOf("inside"), screen: idOf("screen") };
}

export const missingPhotos = (photos: Record<PhotoKind, string | null>) =>
  PHOTO_KINDS.filter((kind) => !photos[kind]).map((kind) => PHOTO_NAMES[kind]);

/** First path parts under /mosques that belong to the site, so no mosque may use them as its address. */
export const RESERVED_SLUGS = new Set(["approvals", "audit-logs", "nearby", "new", "stats"]);
