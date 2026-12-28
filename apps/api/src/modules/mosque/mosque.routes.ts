import { Router, type IRouter } from "express";
import { authenticate, optionalAuth } from "../../middleware/authenticate.js";
import { requireMinRole } from "../../middleware/rbac.js";
import { auditLog } from "../../middleware/audit.js";
import * as ctrl from "./mosque.controller.js";

const router: IRouter = Router();

// Platform overview stats & global audit logs (registered BEFORE /:slug)
router.get("/stats/overview", authenticate, requireMinRole("STAFF"), ctrl.overviewStats);
router.get("/audit-logs", authenticate, requireMinRole("STAFF"), ctrl.listAuditLogs);

// Public reads & SSE display stream
router.get("/", ctrl.list);
router.get("/nearby", ctrl.listNearby);
router.get("/:id/stream", ctrl.streamEvents);
router.get("/:id/images", ctrl.listImages);
router.get("/:slug", optionalAuth, ctrl.getBySlugOrId);

// Authenticated mosque CRUD & config
router.post("/", authenticate, requireMinRole("MOSQUE_ADMIN"), auditLog("mosque.create", "mosque"), ctrl.create);
router.patch("/:id", authenticate, requireMinRole("STAFF"), auditLog("mosque.update", "mosque"), ctrl.update);
router.delete("/:id", authenticate, requireMinRole("SUPER_ADMIN"), auditLog("mosque.delete", "mosque"), ctrl.remove);
router.get("/:id/config", authenticate, requireMinRole("STAFF"), ctrl.getConfig);
router.patch("/:id/config/:section", authenticate, requireMinRole("STAFF"), auditLog("config.update", "config"), ctrl.updateConfig);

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
