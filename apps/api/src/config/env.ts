import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

const rawEnv = {
  ...process.env,
  JWT_SECRET: process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET,
  JWT_ACCESS_EXPIRES_IN:
    process.env.JWT_ACCESS_EXPIRES_IN || process.env.ACCESS_TOKEN_TTL,
  JWT_REFRESH_EXPIRES_IN:
    process.env.JWT_REFRESH_EXPIRES_IN || process.env.REFRESH_TOKEN_TTL,
  EMAIL_FROM: process.env.EMAIL_FROM || process.env.SMTP_FROM,
};

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z
    .string()
    .default("postgresql://postgres:postgres@localhost:5432/postgres"),
  WEB_ORIGIN: z.string().default("http://localhost:3300"),
  // How many reverse proxies sit in front of the API. A number only: Express's
  // `true` would believe any address the caller sends.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  // Upstash Redis: lets all running copies of the API share the sign-in limit
  UPSTASH_REDIS_REST_URL: z.string().default(""),
  UPSTASH_REDIS_REST_TOKEN: z.string().default(""),

  // JWT
  JWT_SECRET: z.string().default("dev-jwt-secret-change-in-production"),
  JWT_REFRESH_SECRET: z.string().default("dev-refresh-secret-change-in-production"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

  // Email (nodemailer)
  SMTP_HOST: z.string().default("smtp.ethereal.email"),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  EMAIL_FROM: z.string().default("no-reply@mawaqit.local"),

  // App
  APP_URL: z.string().default("http://localhost:3300"),
});

export const env = schema.parse(rawEnv);
export type Env = typeof env;
