import { prisma } from "../../config/db.js";
import type { Prisma } from "@prisma/client";

export interface FanOutNotificationInput {
  mosqueId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  excludeUserId?: string;
}

/**
 * Fans out an in-app Notification row to every user who either favorited the mosque
 * or is assigned to administer it (MosqueUser), deduplicating recipients.
 * Best-effort: never blocks or fails the primary mutation.
 */
export async function notifyMosqueSubscribers(input: FanOutNotificationInput): Promise<number> {
  try {
    if (!prisma.notification?.createMany) return 0;

    const [favs, staff] = await Promise.all([
      prisma.favorite?.findMany
        ? prisma.favorite.findMany({
            where: { mosqueId: input.mosqueId },
            select: { userId: true },
          })
        : Promise.resolve([]),
      prisma.mosqueUser?.findMany
        ? prisma.mosqueUser.findMany({
            where: { mosqueId: input.mosqueId },
            select: { userId: true },
          })
        : Promise.resolve([]),
    ]);

    const recipientIds = new Set<string>();
    for (const f of favs) recipientIds.add(f.userId);
    for (const s of staff) recipientIds.add(s.userId);
    if (input.excludeUserId) recipientIds.delete(input.excludeUserId);

    if (recipientIds.size === 0) return 0;

    const payload: Prisma.InputJsonValue = {
      mosqueId: input.mosqueId,
      title: input.title,
      message: input.message,
      ...(input.link ? { link: input.link } : {}),
    };

    const res = await prisma.notification.createMany({
      data: [...recipientIds].map((userId) => ({
        userId,
        type: input.type,
        channel: "IN_APP",
        payload,
        sentAt: new Date(),
      })),
    });

    return res.count;
  } catch {
    return 0;
  }
}
