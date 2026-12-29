import { Router, type IRouter } from "express";
import { authenticate, optionalAuth } from "../../middleware/authenticate.js";
import { requireMinRole } from "../../middleware/rbac.js";
import { auditLog } from "../../middleware/audit.js";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import { env } from "../../config/env.js";
import { PHOTO_KINDS } from "./approval.js";
import * as ctrl from "./mosque.controller.js";

const router: IRouter = Router();

// Platform overview stats & global audit logs (registered BEFORE /:slug)
router.get("/stats/overview", authenticate, requireMinRole("STAFF"), ctrl.overviewStats);
router.get("/audit-logs", authenticate, requireMinRole("STAFF"), ctrl.listAuditLogs);
router.get("/approvals", authenticate, requireMinRole("SUPER_ADMIN"), ctrl.listApprovals);

// Public reads & SSE display stream
router.get("/", optionalAuth, ctrl.list);
router.get("/nearby", ctrl.listNearby);
router.get("/:id/stream", ctrl.streamEvents);
router.get("/:id/images", ctrl.listImages);
router.get("/:slug", optionalAuth, ctrl.getBySlugOrId);

// Authenticated mosque CRUD & config
// Any account can add a mosque; it stays hidden until it has sent its photos and a site administrator approves it.
router.post("/", authenticate, auditLog("mosque.create", "mosque"), ctrl.create);
router.post("/:id/approve", authenticate, requireMinRole("SUPER_ADMIN"), auditLog("mosque.approve", "mosque"), ctrl.approve);
router.post("/:id/decline", authenticate, requireMinRole("SUPER_ADMIN"), auditLog("mosque.decline", "mosque"), ctrl.decline);
router.post("/:id/request-approval", authenticate, requireMinRole("MOSQUE_ADMIN"), auditLog("mosque.request_approval", "mosque"), ctrl.requestApproval);

// Photos are kept in the database, so nobody may send them without end.
const photoLimiter = createRateLimiter({
  windowMs: 60 * 60_000,
  max: env.NODE_ENV === "test" ? 5000 : 30,
  keyPrefix: "approval-photo",
});
const PHOTO = `/:id/approval-photos/:kind(${PHOTO_KINDS.join("|")})`;
router.get("/:id/approval-photos", authenticate, requireMinRole("STAFF"), ctrl.listApprovalPhotos);
router.get(PHOTO, authenticate, requireMinRole("STAFF"), ctrl.getApprovalPhoto);
router.put(PHOTO, authenticate, requireMinRole("STAFF"), photoLimiter, ctrl.readPhoto, auditLog("mosque.photo", "mosque"), ctrl.saveApprovalPhoto);

router.patch("/:id", authenticate, requireMinRole("STAFF"), auditLog("mosque.update", "mosque"), ctrl.update);
router.delete("/:id", authenticate, requireMinRole("SUPER_ADMIN"), auditLog("mosque.delete", "mosque"), ctrl.remove);
router.get("/:id/config", authenticate, requireMinRole("STAFF"), ctrl.getConfig);
router.patch("/:id/config/:section", authenticate, requireMinRole("STAFF"), auditLog("config.update", "config"), ctrl.updateConfig);
router.put("/:id/iqamah-changes", authenticate, requireMinRole("STAFF"), auditLog("iqamah.schedule", "config"), ctrl.setIqamahChanges);
router.put("/:id/friday-rota", authenticate, requireMinRole("STAFF"), auditLog("jumua.rota", "config"), ctrl.setFridayRota);

// Remote display broadcast & status
router.get("/:id/stream-status", authenticate, requireMinRole("STAFF"), ctrl.streamStatus);
router.post("/:id/broadcast", authenticate, requireMinRole("STAFF"), auditLog("display.broadcast", "display"), ctrl.broadcast);
router.get("/:id/audit-logs", authenticate, requireMinRole("STAFF"), ctrl.listAuditLogs);

// Staff / User management CRUD
router.get("/:id/users", authenticate, requireMinRole("MOSQUE_ADMIN"), ctrl.listUsers);
router.post("/:id/users", authenticate, requireMinRole("MOSQUE_ADMIN"), auditLog("staff.assign", "staff"), ctrl.addUser);
router.patch("/:id/users/:userId", authenticate, requireMinRole("MOSQUE_ADMIN"), auditLog("staff.role_update", "staff"), ctrl.updateUserRole);
router.delete("/:id/users/:userId", authenticate, requireMinRole("MOSQUE_ADMIN"), auditLog("staff.revoke", "staff"), ctrl.removeUser);
router.post("/:id/transfer", authenticate, requireMinRole("MOSQUE_ADMIN"), auditLog("mosque.transfer", "mosque"), ctrl.transferOwnership);

// Mosque media gallery CRUD
router.post("/:id/images", authenticate, requireMinRole("STAFF"), auditLog("gallery.add", "gallery"), ctrl.addImage);
router.patch("/:id/images/:imageId", authenticate, requireMinRole("STAFF"), auditLog("gallery.update", "gallery"), ctrl.updateImage);
router.delete("/:id/images/:imageId", authenticate, requireMinRole("STAFF"), auditLog("gallery.delete", "gallery"), ctrl.removeImage);

export default router;
