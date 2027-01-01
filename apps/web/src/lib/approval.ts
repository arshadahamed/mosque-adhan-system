/**
 * New mosques stay hidden from the public until a site administrator has seen photos of them and
 * approves them. The rules are in the API, under modules/mosque.
 */

/** Whether a site administrator has let the mosque go public. */
export type Approval = "approved" | "pending" | "declined";

/** The public can open its pages. A missing value means the mosque is older than approvals. */
export const isApproved = (mosque?: { approval?: Approval } | null) =>
  !mosque?.approval || mosque.approval === "approved";

// ── The screen before the approval ─────────────────────────────────────────────

export interface ScreenOwner {
  slug: string;
  approval?: Approval;
  /** Only while the mosque waits for approval, and only for the people who look after it. */
  setupCode?: string;
}

/**
 * The address of a mosque's screen. One of the photos shows the TV with this app on it, so before
 * the approval the address carries a code that opens the screen. Undefined if no screen would open.
 */
export function screenPath(
  mosque: ScreenOwner | undefined,
  layout: "" | "/classic" | "/portrait" | "/eid" = "",
  options: Record<string, string> = {}
): string | undefined {
  if (!mosque) return undefined;
  const approved = isApproved(mosque);
  if (!approved && !mosque.setupCode) return undefined;
  const query = new URLSearchParams({ ...(!approved && { setup: mosque.setupCode }), ...options }).toString();
  return `/mosques/${mosque.slug}${layout}${query && `?${query}`}`;
}

/** Keeps the codes on the TV, for the pages and for the API. */
export const SETUP_COOKIE = "mosque_setup";
/** The API looks at no more than this. */
const MAX_CODES = 5;

const isSetupCode = (code: string) => /^\d{8}$/.test(code);

/** The codes in the cookie, safe to pass on. */
export const setupCodes = (cookie: string | undefined) => (cookie ?? "").split(".").filter(isSetupCode);

/** The cookie with one more code. The newest comes first, so the oldest makes way. */
export const addSetupCode = (cookie: string | undefined, code: string) =>
  [code, ...setupCodes(cookie).filter((known) => known !== code)].slice(0, MAX_CODES).join(".");

/** The code someone typed, or null when it cannot be one. */
export function readSetupCode(typed: string): string | null {
  const code = typed.replace(/\s/g, "");
  return isSetupCode(code) ? code : null;
}

/** The mosque was declined while its screen was on. Every other failure is a lost connection. */
export const isTurnedAway = (status: number, approval: Approval | undefined) =>
  status === 404 && approval === "pending";

// ── The photos ─────────────────────────────────────────────────────────────────

export const PHOTO_KINDS = ["outside", "inside", "screen"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

/** The id of each photo, or null while it is missing. */
export type Photos = Record<PhotoKind, string | null>;

export const photosSent = (photos: Photos | undefined) => PHOTO_KINDS.filter((kind) => photos?.[kind]).length;
