import { Router, type IRouter } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireMinRole } from "../../middleware/rbac.js";
import { auditLog } from "../../middleware/audit.js";
import * as ctrl from "./auth.controller.js";

const router: IRouter = Router();

// Public
router.post("/register", ctrl.register);
router.post("/verify-email", ctrl.verifyEmail);
router.post("/resend-verification", ctrl.resendVerification);
router.post("/login", ctrl.login);
router.post("/2fa/verify", ctrl.verifyTwoFactor);
router.post("/refresh", ctrl.refresh);
router.post("/logout", ctrl.logout);
router.post("/forgot-password", ctrl.forgotPassword);
router.post("/reset-password", ctrl.resetPassword);

// Authenticated
router.use(authenticate);
router.get("/me", ctrl.getMe);
router.patch("/me", ctrl.updateMe);
router.delete("/me", auditLog("account.delete", "user"), ctrl.deleteMe);
router.get("/export", ctrl.exportMyData);
router.get("/sessions", ctrl.listSessions);
router.delete("/sessions/:sessionId", ctrl.revokeSession);
router.get("/users", requireMinRole("SUPER_ADMIN"), ctrl.listUsers);
router.patch(
  "/users/:userId/role",
  requireMinRole("SUPER_ADMIN"),
  auditLog("user.role_update", "user"),
  ctrl.updateUserRole
);
router.post("/change-password", ctrl.changePassword);
router.post("/2fa/setup", ctrl.setupTwoFactor);
router.post("/2fa/confirm", ctrl.confirmTwoFactor);
router.delete("/2fa", ctrl.disableTwoFactor);

export default router;
