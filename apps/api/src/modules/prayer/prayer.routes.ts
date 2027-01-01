import { Router, type IRouter } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireMinRole } from "../../middleware/rbac.js";
import { auditLog } from "../../middleware/audit.js";
import * as ctrl from "./prayer.controller.js";

const router: IRouter = Router({ mergeParams: true });

// Public
router.get("/today", ctrl.getToday);
router.get("/years", ctrl.listYears);
router.get("/check", authenticate, requireMinRole("STAFF"), ctrl.checkSchedule);
router.get("/:year/export", ctrl.exportCsv);
router.get("/:year/:month", ctrl.getMonth);

// Authenticated (STAFF+)
router.post("/generate", authenticate, requireMinRole("STAFF"), auditLog("prayer_times.generate", "prayer_times"), ctrl.generateSchedule);
router.post("/rollover", authenticate, requireMinRole("STAFF"), auditLog("prayer_times.rollover", "prayer_times"), ctrl.rolloverSchedule);
router.post("/copy", authenticate, requireMinRole("MOSQUE_ADMIN"), auditLog("prayer_times.copy", "prayer_times"), ctrl.copySchedule);
router.patch("/fixing", authenticate, requireMinRole("STAFF"), auditLog("prayer_times.fixing", "prayer_times"), ctrl.applyFixing);
router.post("/", authenticate, requireMinRole("STAFF"), auditLog("prayer_times.upload", "prayer_times"), ctrl.uploadSchedule);
router.patch("/:year/:month/shift", authenticate, requireMinRole("STAFF"), auditLog("prayer_times.shift", "prayer_times"), ctrl.shiftMonth);
router.patch("/:year/:month", authenticate, requireMinRole("STAFF"), auditLog("prayer_times.import_month", "prayer_times"), ctrl.bulkUpdateMonth);
router.patch("/:year/:month/:day", authenticate, requireMinRole("STAFF"), auditLog("prayer_times.update_day", "prayer_times"), ctrl.updateDay);
router.delete("/:year/:month", authenticate, requireMinRole("STAFF"), auditLog("prayer_times.clear_month", "prayer_times"), ctrl.clearMonth);

export default router;
