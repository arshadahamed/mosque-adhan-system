import express, { Router, type IRouter } from "express";
import { authenticate, optionalAuth } from "../../middleware/authenticate.js";
import { requireMinRole } from "../../middleware/rbac.js";
import { auditLog } from "../../middleware/audit.js";
import * as ctrl from "./content.controller.js";

const router: IRouter = Router({ mergeParams: true });

// Announcements (static paths registered BEFORE /:id)
router.get("/announcements", optionalAuth, ctrl.listAnnouncements);
router.post("/announcements", authenticate, requireMinRole("STAFF"), auditLog("announcement.create", "announcement"), ctrl.createAnnouncement);
router.patch("/announcements/reorder", authenticate, requireMinRole("STAFF"), auditLog("announcement.reorder", "announcement"), ctrl.reorderAnnouncements);
router.patch("/announcements/bulk", authenticate, requireMinRole("STAFF"), auditLog("announcement.bulk_toggle", "announcement"), ctrl.bulkToggleAnnouncements);
router.patch("/announcements/:id", authenticate, requireMinRole("STAFF"), auditLog("announcement.update", "announcement"), ctrl.updateAnnouncement);
router.delete("/announcements/:id", authenticate, requireMinRole("STAFF"), auditLog("announcement.delete", "announcement"), ctrl.deleteAnnouncement);

// Direct photo/video upload for announcements (up to 50 MB)
router.post(
  "/media/upload",
  authenticate,
  requireMinRole("STAFF"),
  express.raw({ type: ["image/*", "video/*"], limit: "50mb" }),
  ctrl.uploadAnnouncementMedia
);

// Flash messages
router.get("/flash-messages", ctrl.listFlashMessages);
router.post("/flash-messages", authenticate, requireMinRole("STAFF"), auditLog("flash_message.create", "flash_message"), ctrl.createFlashMessage);
router.patch("/flash-messages/:id", authenticate, requireMinRole("STAFF"), auditLog("flash_message.update", "flash_message"), ctrl.updateFlashMessage);
router.delete("/flash-messages/:id", authenticate, requireMinRole("STAFF"), auditLog("flash_message.delete", "flash_message"), ctrl.deleteFlashMessage);

// Events
router.get("/events", ctrl.listEvents);
router.post("/events", authenticate, requireMinRole("STAFF"), auditLog("event.create", "event"), ctrl.createEvent);
router.patch("/events/:id", authenticate, requireMinRole("STAFF"), auditLog("event.update", "event"), ctrl.updateEvent);
router.delete("/events/:id", authenticate, requireMinRole("STAFF"), auditLog("event.delete", "event"), ctrl.deleteEvent);

export default router;
