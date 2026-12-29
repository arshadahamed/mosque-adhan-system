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

/** First path parts under /mosques that belong to the site, so no mosque may use them as its address. */
export const RESERVED_SLUGS = new Set(["approvals", "audit-logs", "nearby", "new", "stats"]);
