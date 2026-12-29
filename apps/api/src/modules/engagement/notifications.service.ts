import { prisma } from "../../config/db.js";
import type { Prisma } from "@prisma/client";
import { noticeHtml, sendMail } from "../../lib/email.js";
import { logger } from "../../lib/logger.js";

export interface FanOutNotificationInput {
  mosqueId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  excludeUserId?: string;
}

/**
 * Tells specific people something, in the app and by email.
 * Best-effort like the rest: a mail server that is down never fails what the person was doing.
 */
export async function notifyPeople(
  people: { id: string; email: string }[],
  notice: {
    type: string;
    title: string;
    message: string;
    link: string;
    mosqueId: string;
    /** Wording of the button in the email. */
    email: string;
  }
): Promise<void> {
  const { type, title, message, link, mosqueId, email } = notice;
  if (people.length === 0) return;
  await prisma.notification
    .createMany({
      data: people.map(({ id }) => ({
        userId: id,
        type,
        channel: "IN_APP",
        payload: { mosqueId, title, message, link },
        sentAt: new Date(),
      })),
    })
    .catch((err: unknown) => logger.error({ err }, "Could not save notifications"));

  for (const person of people) {
    void sendMail({ to: person.email, subject: title, html: noticeHtml([title, message], { href: link, label: email }) }).catch(
      (err: unknown) => logger.error({ err }, "Could not send a notification email")
    );
  }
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
