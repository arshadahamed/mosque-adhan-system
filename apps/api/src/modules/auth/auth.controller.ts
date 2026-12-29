import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as svc from "./auth.service.js";
import { env } from "../../config/env.js";
import { AppError } from "../../middleware/error.js";

const COOKIE_NAME = "refresh_token";
const cookieOpts = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

function meta(req: Request) {
  return {
    ip: req.ip,
    userAgent: req.headers["user-agent"],
    sessionId: req.cookies?.session_id as string | undefined,
  };
}

// POST /auth/register
export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      email: z.string().trim().toLowerCase().email(),
      password: z.string().min(8),
      firstName: z.string().optional(),
      lastName: z.string().optional(),
    }).parse(req.body);

    const data = await svc.register(body);
    res.status(201).json({ success: true, data });
  } catch (e) { next(e); }
}

// POST /auth/verify-email
export async function verifyEmail(req: Request, res: Response, next: NextFunction) {
  try {
    const { token } = z.object({ token: z.string() }).parse(req.body);
    const data = await svc.verifyEmail(token);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// POST /auth/resend-verification
export async function resendVerification(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = z.object({ email: z.string().trim().toLowerCase().email() }).parse(req.body);
    const data = await svc.resendVerificationEmail(email);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// POST /auth/login
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      email: z.string().trim().toLowerCase().email(),
      password: z.string(),
    }).parse(req.body);

    const result = await svc.login(body, meta(req));

    if ("requiresTwoFactor" in result) {
      res.json({ success: true, data: result });
      return;
    }

    res.cookie(COOKIE_NAME, result.refreshToken, cookieOpts);
    res.cookie("session_id", result.sessionId, { ...cookieOpts, httpOnly: false });
    res.json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
  } catch (e) { next(e); }
}

// POST /auth/2fa/verify
export async function verifyTwoFactor(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      mfaToken: z.string(),
      code: z.string().length(6),
    }).parse(req.body);

    const result = await svc.verifyTwoFactor(body, meta(req));
    res.cookie(COOKIE_NAME, result.refreshToken, cookieOpts);
    res.cookie("session_id", result.sessionId, { ...cookieOpts, httpOnly: false });
    res.json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
  } catch (e) { next(e); }
}

// POST /auth/2fa/setup
export async function setupTwoFactor(req: Request, res: Response, next: NextFunction) {
  try {
    const { password, currentCode } = z.object({
      password: z.string().min(1, "Password required"),
      currentCode: z.string().length(6).optional(),
    }).parse(req.body);
    const data = await svc.setupTwoFactor((req as any).user.sub, password, currentCode);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// POST /auth/2fa/confirm
export async function confirmTwoFactor(req: Request, res: Response, next: NextFunction) {
  try {
    const { code } = z.object({ code: z.string().length(6) }).parse(req.body);
    const data = await svc.confirmTwoFactor((req as any).user.sub, code);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// DELETE /auth/2fa
export async function disableTwoFactor(req: Request, res: Response, next: NextFunction) {
  try {
    const { code } = z.object({ code: z.string().length(6) }).parse(req.body);
    const data = await svc.disableTwoFactor((req as any).user.sub, code);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// POST /auth/refresh
export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[COOKIE_NAME] as string | undefined;
    if (!token) throw new AppError(401, "MISSING_TOKEN", "No refresh token");

    const result = await svc.refreshTokens(token, meta(req));
    res.cookie(COOKIE_NAME, result.refreshToken, cookieOpts);
    res.cookie("session_id", result.sessionId, { ...cookieOpts, httpOnly: false });
    res.json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
  } catch (e) { next(e); }
}

// POST /auth/logout
export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[COOKIE_NAME] as string | undefined;
    if (token) await svc.logout(token, req.cookies?.session_id);
    res.clearCookie(COOKIE_NAME);
    res.clearCookie("session_id");
    res.json({ success: true, data: { loggedOut: true } });
  } catch (e) { next(e); }
}

// POST /auth/forgot-password
export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = z.object({ email: z.string().trim().toLowerCase().email() }).parse(req.body);
    const data = await svc.forgotPassword(email);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// POST /auth/reset-password
export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      token: z.string(),
      password: z.string().min(8),
    }).parse(req.body);
    const data = await svc.resetPassword(body.token, body.password);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// POST /auth/change-password
export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      oldPassword: z.string(),
      newPassword: z.string().min(8),
    }).parse(req.body);
    const data = await svc.changePassword((req as any).user.sub, body.oldPassword, body.newPassword);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// GET /auth/me
export async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.getMe((req as any).user.sub);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// PATCH /auth/me
export async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        firstName: z.string().trim().max(80).nullable().optional(),
        lastName: z.string().trim().max(80).nullable().optional(),
        locale: z.enum(["en", "ar", "fr", "de", "tr", "ta"]).optional(),
      })
      .parse(req.body);
    const data = await svc.updateMe((req as any).user.sub, body);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// GET /auth/export
export async function exportMyData(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.exportMyData((req as any).user.sub);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// GET /auth/sessions
export async function listSessions(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.listSessions((req as any).user.sub, req.cookies?.session_id);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// DELETE /auth/sessions/:sessionId
export async function revokeSession(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await svc.revokeSession((req as any).user.sub, req.params.sessionId);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// DELETE /auth/me
export async function deleteMe(req: Request, res: Response, next: NextFunction) {
  try {
    const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
    const data = await svc.deleteMyAccount((req as any).user.sub, password);
    res.clearCookie(COOKIE_NAME);
    res.clearCookie("session_id");
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// GET /auth/users  (SUPER_ADMIN)
export async function listUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z
      .object({
        search: z.string().trim().optional(),
        role: z.enum(["SUPER_ADMIN", "MOSQUE_ADMIN", "STAFF", "PUBLIC"]).optional(),
        limit: z.coerce
          .number()
          .int()
          .default(60)
          .transform((n) => Math.min(Math.max(n, 1), 200)),
      })
      .parse(req.query);
    const data = await svc.listUsersForAdmin({
      search: q.search || undefined,
      role: q.role,
      limit: q.limit,
    });
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// PATCH /auth/users/:userId/role  (SUPER_ADMIN)
export async function updateUserRole(req: Request, res: Response, next: NextFunction) {
  try {
    const { role } = z
      .object({ role: z.enum(["SUPER_ADMIN", "MOSQUE_ADMIN", "STAFF", "PUBLIC"]) })
      .parse(req.body);
    const data = await svc.updateUserRoleForAdmin(
      (req as any).user.sub,
      req.params.userId,
      role
    );
    res.json({ success: true, data });
  } catch (e) { next(e); }
}
