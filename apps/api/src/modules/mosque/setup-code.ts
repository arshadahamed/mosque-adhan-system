import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";

/** Set by the website when a TV opens /mosques/<address>?setup=<code>. */
export const SETUP_COOKIE = "mosque_setup";

/** A device can set up a few mosques; their codes are joined by dots. */
const MAX_CODES = 5;

/**
 * Opens the screens of a mosque that is waiting for approval, because one of the photos it needs is
 * of its TV with this app on it. The code follows from the mosque's id, so nothing has to be stored,
 * and it has only digits because it is typed with a remote control.
 */
export function setupCode(mosqueId: string): string {
  const digest = createHmac("sha256", env.JWT_SECRET).update(`setup:${mosqueId}`).digest();
  return String(digest.readUInt32BE() % 100_000_000).padStart(8, "0");
}

export function hasSetupCode(mosqueId: string, cookie: unknown): boolean {
  if (typeof cookie !== "string") return false;
  const right = Buffer.from(setupCode(mosqueId));
  return cookie
    .split(".")
    .slice(0, MAX_CODES)
    .map((code) => Buffer.from(code))
    .some((code) => code.length === right.length && timingSafeEqual(code, right));
}
