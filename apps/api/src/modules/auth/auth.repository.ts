import { prisma } from "../../config/db.js";
import type { Prisma, Role, User } from "@prisma/client";
import { createHash } from "crypto";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Users
export const findUserByEmail = (email: string) =>
  prisma.user.findUnique({ where: { email } });

export const findUserById = (id: string) =>
  prisma.user.findUnique({ where: { id } });

export const createUser = (data: {
  email: string;
  passwordHash: string;
  firstName?: string;
  lastName?: string;
}) => prisma.user.create({ data });

export const updateUser = (id: string, data: Partial<User>) =>
  prisma.user.update({ where: { id }, data });

export const deleteUserById = (id: string) =>
  prisma.user.delete({ where: { id } });

export const countSuperAdmins = () =>
  prisma.user.count({ where: { role: "SUPER_ADMIN", status: "active" } });

export const listPlatformUsers = (opts: {
  search?: string;
  role?: Role;
  limit: number;
}) => {
  const where: Prisma.UserWhereInput = {};
  if (opts.role) where.role = opts.role;
  if (opts.search) {
    where.OR = [
      { email: { contains: opts.search, mode: "insensitive" } },
      { firstName: { contains: opts.search, mode: "insensitive" } },
      { lastName: { contains: opts.search, mode: "insensitive" } },
    ];
  }
  return prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: opts.limit,
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      locale: true,
      role: true,
      emailVerified: true,
      twoFactorEnabled: true,
      status: true,
      createdAt: true,
      _count: { select: { sessions: true } },
      mosqueLinks: {
        select: {
          role: true,
          mosque: { select: { id: true, name: true, slug: true } },
        },
      },
    },
  });
};

// Refresh tokens
export const createRefreshToken = (data: {
  userId: string;
  tokenHash: string;
  family: string;
  expiresAt: Date;
}) => prisma.refreshToken.create({ data });

export const findRefreshToken = (tokenHash: string) =>
  prisma.refreshToken.findUnique({ where: { tokenHash } });

export const revokeRefreshToken = (id: string) =>
  prisma.refreshToken.update({ where: { id }, data: { revokedAt: new Date() } });

export const revokeFamily = (family: string) =>
  prisma.refreshToken.updateMany({ where: { family }, data: { revokedAt: new Date() } });

export const revokeUserFamily = (userId: string, family: string) =>
  prisma.refreshToken.updateMany({
    where: { userId, family, revokedAt: null },
    data: { revokedAt: new Date() },
  });

export const deleteExpiredTokens = (userId: string) =>
  prisma.refreshToken.deleteMany({
    where: { userId, expiresAt: { lt: new Date() } },
  });

export const revokeAllUserTokens = (userId: string) =>
  prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

export const deleteAllUserSessions = (userId: string) =>
  prisma.session.deleteMany({ where: { userId } });

// Sessions
export const upsertSession = (data: {
  id: string;
  userId: string;
  ip?: string;
  userAgent?: string;
}) =>
  prisma.session.upsert({
    where: { id: data.id },
    create: { ...data, lastSeenAt: new Date() },
    update: { lastSeenAt: new Date() },
  });

export const deleteSession = (id: string) =>
  prisma.session.delete({ where: { id } }).catch(() => null);

export const listUserSessions = (userId: string) =>
  prisma.session.findMany({
    where: { userId },
    orderBy: { lastSeenAt: "desc" },
    take: 25,
  });

export const deleteUserSession = (userId: string, sessionId: string) =>
  prisma.session.deleteMany({
    where: { id: sessionId, userId },
  });

// Settings used for email-verify & password-reset tokens (stored as Setting rows)
export const setTokenSetting = (key: string, value: object) =>
  prisma.setting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });

export const getTokenSetting = (key: string) =>
  prisma.setting.findUnique({ where: { key } });

export const deleteTokenSetting = (key: string) =>
  prisma.setting.delete({ where: { key } }).catch(() => null);

export const findUserMosqueMemberships = async (userId: string) => {
  if (!prisma.mosqueUser?.findMany) return [];
  return prisma.mosqueUser.findMany({
    where: { userId },
    select: {
      role: true,
      mosque: { select: { id: true, slug: true, name: true, city: true, countryCode: true } },
    },
  });
};

export const findUserRecentAuditLogs = async (userId: string) => {
  if (!prisma.auditLog?.findMany) return [];
  return prisma.auditLog.findMany({
    where: { actorUserId: userId },
    select: { id: true, action: true, entity: true, entityId: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
};
