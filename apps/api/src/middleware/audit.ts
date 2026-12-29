import type { Request, Response, NextFunction } from "express";
import { prisma } from "../config/db.js";

const SENSITIVE_KEYS = new Set([
  "password",
  "oldPassword",
  "newPassword",
  "passwordHash",
  "twoFactorSecret",
  "token",
  "refreshToken",
  "accessToken",
  "mfaToken",
]);

function redact(value: unknown): unknown {
  if (Buffer.isBuffer(value)) return `[${value.length} bytes]`;
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEYS.has(k) ? "[REDACTED]" : redact(v);
    }
    return out;
  }
  return value;
}

export function auditLog(action: string, entity: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? null; // read now: a closed connection has no address
    res.on("finish", () => {
      if (res.statusCode >= 400) return;
      const entityId = (req.params.mosqueId ?? req.params.id) || null;
      prisma.auditLog
        .create({
          data: {
            actorUserId: req.user?.sub ?? null,
            action,
            entity,
            entityId,
            metadata: {
              body: redact(req.body ?? {}),
              params: req.params ?? {},
            } as object,
            ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
        })
        .catch(() => {
          // audit failures must never break user requests
        });
    });
    next();
  };
}
