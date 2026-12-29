import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  secure: env.SMTP_PORT === 465,
});

interface MailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendMail(opts: MailOptions): Promise<void> {
  await transporter.sendMail({ from: env.EMAIL_FROM, ...opts });
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A plain message with one link into the app. Mosque names and reasons are typed by people, so all text is escaped. */
export function noticeHtml(lines: string[], link: { href: string; label: string }): string {
  const url = `${env.APP_URL}${link.href}`;
  return [...lines.map((l) => `<p>${escapeHtml(l)}</p>`), `<p><a href="${escapeHtml(url)}">${escapeHtml(link.label)}</a></p>`].join("");
}

export function emailVerifyHtml(token: string): string {
  const url = `${env.APP_URL}/verify-email?token=${token}`;
  return `<p>Verify your email: <a href="${url}">${url}</a></p><p>Expires in 24 hours.</p>`;
}

export function passwordResetHtml(token: string): string {
  const url = `${env.APP_URL}/reset-password?token=${token}`;
  return `<p>Reset your password: <a href="${url}">${url}</a></p><p>Expires in 1 hour.</p>`;
}
