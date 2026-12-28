import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";

const SAFE_ID_RE = /^[a-zA-Z0-9._-]{4,128}$/;

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header("x-request-id");
  const id = incoming && SAFE_ID_RE.test(incoming) ? incoming : randomUUID();
  (req as Request & { requestId?: string }).requestId = id;
  res.setHeader("X-Request-ID", id);
  next();
}
