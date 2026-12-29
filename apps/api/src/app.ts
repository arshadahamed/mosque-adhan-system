import express, { type Express } from "express";
import path from "node:path";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { openApiSpec } from "./config/openapi.js";
import { renderOpenApiDocsHtml } from "./config/docs-html.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { createRateLimiter } from "./middleware/rate-limit.js";
import { notFound, errorHandler } from "./middleware/error.js";
import authRoutes from "./modules/auth/auth.routes.js";
import { hideUnapproved } from "./modules/mosque/hide-unapproved.js";
import { optionalAuth } from "./middleware/authenticate.js";
import mosqueRoutes from "./modules/mosque/mosque.routes.js";
import prayerRoutes from "./modules/prayer/prayer.routes.js";
import widgetRoutes from "./modules/prayer/widget.routes.js";
import contentRoutes from "./modules/content/content.routes.js";
import engagementRoutes from "./modules/engagement/engagement.routes.js";
import brandRoutes from "./modules/brand/brand.routes.js";
import { getBrandName } from "./modules/brand/brand.service.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY); // decides what req.ip is
  app.use(requestIdMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  const isTest = env.NODE_ENV === "test";
  const authLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: isTest ? 5000 : 60,
    keyPrefix: "auth",
    shared: true,
  });
  const apiLimiter = createRateLimiter({
    windowMs: 60_000,
    max: isTest ? 10000 : 600,
    keyPrefix: "api",
  });
  app.use("/api/v1", apiLimiter);

  // Serve uploaded mosque announcement photos & videos
  app.use(
    "/api/v1/uploads",
    express.static(path.resolve(process.cwd(), "uploads"), {
      maxAge: "7d",
      fallthrough: true,
    })
  );

  app.get("/api/v1/health", (_req, res) => {
    res.json({
      success: true,
      data: { status: "ok", uptime: process.uptime(), env: env.NODE_ENV },
    });
  });

  app.get("/api/v1/openapi.json", async (_req, res) => {
    res.json(openApiSpec(await getBrandName()));
  });

  app.get("/api/v1/docs", async (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(renderOpenApiDocsHtml(openApiSpec(await getBrandName())));
  });

  app.use("/api/v1/auth", authLimiter, authRoutes);
  app.use("/api/v1/brand", brandRoutes);
  app.use("/api/v1/mosques/:mosqueId", optionalAuth, hideUnapproved);
  app.use("/api/v1", engagementRoutes);
  app.use("/api/v1/mosques", mosqueRoutes);
  app.use("/api/v1/mosques/:mosqueId/prayer-times", prayerRoutes);
  app.use("/api/v1/mosques/:mosqueId/widget", widgetRoutes);
  app.use("/api/v1/mosques/:mosqueId", contentRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
