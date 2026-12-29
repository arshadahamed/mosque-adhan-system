import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middleware/error.js";
import { RESERVED_SLUGS, approvalOf } from "./approval.js";
import * as repo from "./mosque.repository.js";
import { SETUP_COOKIE, hasSetupCode } from "./setup-code.js";

/** Sits in front of every /mosques/:mosqueId address, so a new endpoint cannot forget to check. */
export async function hideUnapproved(req: Request, _res: Response, next: NextFunction) {
  try {
    const slugOrId = req.params.mosqueId;
    if (RESERVED_SLUGS.has(slugOrId)) return next();
    const user = req.user && { id: req.user.sub, role: req.user.role };
    const hidden = await repo.findHiddenMosque(slugOrId, user);
    if (!hidden) return next();

    // The mosque's own TV, being set up before the approval. It only reads.
    const waiting = req.method === "GET" && approvalOf(hidden) === "pending";
    if (waiting && hasSetupCode(hidden.id, req.cookies?.[SETUP_COOKIE])) return next();

    if (!user && req.headers.authorization) {
      // Its own admin with an expired token: 401 lets the browser renew it and try again.
      return next(new AppError(401, "INVALID_TOKEN", "Token invalid or expired"));
    }
    next(new AppError(404, "NOT_FOUND", "Mosque not found"));
  } catch (e) {
    next(e);
  }
}
