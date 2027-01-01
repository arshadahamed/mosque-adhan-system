import { env } from "../config/env.js";

const ANSWER_WITHIN_MS = 1000;

export const hasSharedCounter = () =>
  Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN);

/**
 * Adds one to a count that every running copy of the API shares, and returns the
 * new total. Rejects when Upstash cannot be reached, refuses, or is slow.
 */
export async function countShared(key: string, expiresInMs: number): Promise<number> {
  const res = await fetch(new URL("/pipeline", env.UPSTASH_REDIS_REST_URL), {
    method: "POST",
    headers: { Authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}` },
    body: JSON.stringify([
      ["INCR", key],
      ["PEXPIRE", key, expiresInMs],
    ]),
    signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
  });
  const replies = (await res.json()) as Array<{ result?: unknown; error?: string }>;
  const count = replies[0]?.result;
  if (typeof count !== "number") {
    throw new Error(`Upstash answered ${res.status}: ${replies[0]?.error ?? "no count"}`);
  }
  return count;
}
