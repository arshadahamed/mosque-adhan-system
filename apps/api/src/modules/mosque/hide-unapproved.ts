import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middleware/error.js";
import { RESERVED_SLUGS } from "./approval.js";
import * as repo from "./mosque.repository.js";

/** Sits in front of every /mosques/:mosqueId address, so a new endpoint cannot forget to check. */
export async function hideUnapproved(req: Request, _res: Response, next: NextFunction) {
  try {
    const slugOrId = req.params.mosqueId;
    if (RESERVED_SLUGS.has(slugOrId)) return next();
    const hidden = await repo.findUnapprovedMosque(slugOrId);
    if (!hidden) return next();

    if (req.user) {
      if (req.user.role === "SUPER_ADMIN") return next();
      if (await repo.findMosqueUser(req.user.sub, hidden.id)) return next();
    } else if (req.headers.authorization) {
      // Its own admin with an expired token: 401 lets the browser renew it and try again.
      return next(new AppError(401, "INVALID_TOKEN", "Token invalid or expired"));
    }
    next(new AppError(404, "NOT_FOUND", "Mosque not found"));
  } catch (e) {
    next(e);
  }
}
