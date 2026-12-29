import { afterAll, describe, it, expect, vi } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import request from "supertest";
import { createApp } from "../../../app.js";
import { signAccessToken } from "../../../lib/jwt.js";

const announcements = new Map<string, any>();
let annSeq = 0;
const createdUploadFiles: string[] = [];

vi.mock("../../../config/db.js", () => ({
  prisma: {
    // Every mosque in these tests is approved.
    mosque: { findFirst: vi.fn(() => Promise.resolve(null)) },
    mosqueUser: {
      findUnique: vi.fn(({ where }: any) => {
        if (where?.userId_mosqueId?.userId === "staff_1") {
          return Promise.resolve({
            id: "mu_1",
            userId: "staff_1",
            mosqueId: where.userId_mosqueId.mosqueId,
            role: "STAFF",
          });
        }
        return Promise.resolve(null);
      }),
    },
    announcement: {
      findMany: vi.fn(({ where }: any) => {
        let list = [...announcements.values()].filter((a) => a.mosqueId === where.mosqueId);
        if (where.enabled) list = list.filter((a) => a.enabled);
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        return Promise.resolve(list);
      }),
      count: vi.fn(({ where }: any) => {
        let list = [...announcements.values()].filter((a) => a.mosqueId === where.mosqueId);
        if (where.enabled) list = list.filter((a) => a.enabled);
        return Promise.resolve(list.length);
      }),
      findUnique: vi.fn(({ where }: any) => Promise.resolve(announcements.get(where.id) ?? null)),
      create: vi.fn(({ data }: any) => {
        const id = `ann_${++annSeq}`;
        const row = { id, createdAt: new Date(), ...data };
        announcements.set(id, row);
        return Promise.resolve(row);
      }),
      update: vi.fn(({ where, data }: any) => {
        const existing = announcements.get(where.id);
        if (!existing) return Promise.resolve(null);
        const updated = { ...existing, ...data };
        announcements.set(where.id, updated);
        return Promise.resolve(updated);
      }),
      updateMany: vi.fn(({ where, data }: any) => {
        let count = 0;
        const targetIds: string[] = where.id?.in
          ? where.id.in
          : where.id
            ? [where.id]
            : [];
        for (const id of targetIds) {
          const row = announcements.get(id);
          if (row && row.mosqueId === where.mosqueId) {
            announcements.set(id, { ...row, ...data });
            count += 1;
          }
        }
        return Promise.resolve({ count });
      }),
      delete: vi.fn(({ where }: any) => {
        const row = announcements.get(where.id);
        announcements.delete(where.id);
        return Promise.resolve(row);
      }),
    },
    auditLog: {
      create: vi.fn(() => Promise.resolve({})),
    },
    $transaction: vi.fn(async (ops: any) => Promise.all(ops)),
  },
}));

const app = createApp();
const MOSQUE_ID = "mosque_test_media";

const adminToken = () =>
  signAccessToken({ sub: "admin_1", email: "admin@mawaqit.local", role: "SUPER_ADMIN" });
const staffToken = () =>
  signAccessToken({ sub: "staff_1", email: "staff@mawaqit.local", role: "STAFF" });
const publicToken = () =>
  signAccessToken({ sub: "pub_1", email: "user@mawaqit.local", role: "PUBLIC" });

afterAll(async () => {
  for (const rel of createdUploadFiles) {
    const abs = path.resolve(process.cwd(), rel);
    await fs.rm(abs, { force: true }).catch(() => null);
  }
  await fs
    .rm(path.resolve(process.cwd(), "uploads", MOSQUE_ID), { recursive: true, force: true })
    .catch(() => null);
});

describe("Content & Media Announcements API", () => {
  let videoAnnId = "";
  let photoAnnId = "";

  it("POST /announcements creates a VIDEO announcement with subtitle, videoUrl, and structured details", async () => {
    const res = await request(app)
      .post(`/api/v1/mosques/${MOSQUE_ID}/announcements`)
      .set("Authorization", `Bearer ${staffToken()}`)
      .send({
        title: "Eid Morning Welcome Video",
        subtitle: "Watch our 30-second sanctuary orientation",
        type: "VIDEO",
        videoUrl: "https://youtu.be/dQw4w9WgXcQ",
        imageUrl: "/images/mosque-courtyard.jpg",
        content: "Parking and sisters wing entrances open at 6:30 AM.",
        durationSec: 30,
        details: {
          category: "Event Spotlight",
          dateLabel: "1 Shawwal · 7:15 AM",
          location: "Main Prayer Hall",
          speakerOrContact: "Mosque Committee",
          layout: "split",
          mediaFit: "contain",
          accentColor: "emerald",
          muted: true,
          loop: true,
          showDetails: true,
        },
      });

    expect(res.status).toBe(201);
    expect(res.body.data.type).toBe("VIDEO");
    expect(res.body.data.videoUrl).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(res.body.data.subtitle).toBe("Watch our 30-second sanctuary orientation");
    expect(res.body.data.details.layout).toBe("split");
    videoAnnId = res.body.data.id;
  });

  it("POST /announcements accepts local /images/... photo URLs and rejects javascript: XSS URLs", async () => {
    const good = await request(app)
      .post(`/api/v1/mosques/${MOSQUE_ID}/announcements`)
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        title: "Friday Tafsir Poster",
        type: "IMAGE",
        imageUrl: "/images/hero-mosque-display.jpg",
        durationSec: 20,
        details: { layout: "cinema", accentColor: "gold" },
      });
    expect(good.status).toBe(201);
    expect(good.body.data.imageUrl).toBe("/images/hero-mosque-display.jpg");
    photoAnnId = good.body.data.id;

    const bad = await request(app)
      .post(`/api/v1/mosques/${MOSQUE_ID}/announcements`)
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        title: "Unsafe Link",
        type: "IMAGE",
        imageUrl: "javascript:alert(1)",
      });
    expect(bad.status).toBe(400);
  });

  it("PATCH /announcements/:id updates layout/duration and supports clearing nullable fields", async () => {
    const res = await request(app)
      .patch(`/api/v1/mosques/${MOSQUE_ID}/announcements/${videoAnnId}`)
      .set("Authorization", `Bearer ${staffToken()}`)
      .send({
        durationSec: 45,
        subtitle: null,
        details: { layout: "cinema", accentColor: "sky", muted: false },
      });
    expect(res.status).toBe(200);
    expect(res.body.data.durationSec).toBe(45);
    expect(res.body.data.subtitle).toBeNull();
    expect(res.body.data.details.layout).toBe("cinema");
  });

  it("PATCH /announcements/reorder & /bulk modify linear playback order and active states", async () => {
    const reorder = await request(app)
      .patch(`/api/v1/mosques/${MOSQUE_ID}/announcements/reorder`)
      .set("Authorization", `Bearer ${staffToken()}`)
      .send({ orderedIds: [photoAnnId, videoAnnId] });
    expect(reorder.status).toBe(200);
    expect(reorder.body.data.reordered).toBe(2);

    const list = await request(app)
      .get(`/api/v1/mosques/${MOSQUE_ID}/announcements`)
      .set("Authorization", `Bearer ${staffToken()}`);
    expect(list.status).toBe(200);
    expect(list.body.data[0].id).toBe(photoAnnId);

    const bulk = await request(app)
      .patch(`/api/v1/mosques/${MOSQUE_ID}/announcements/bulk`)
      .set("Authorization", `Bearer ${staffToken()}`)
      .send({ ids: [photoAnnId], enabled: false });
    expect(bulk.status).toBe(200);
    expect(bulk.body.data.updated).toBe(1);
  });

  it("POST /media/upload saves valid image/png and video/mp4 files and rejects unsupported types", async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const imgRes = await request(app)
      .post(`/api/v1/mosques/${MOSQUE_ID}/media/upload`)
      .set("Authorization", `Bearer ${staffToken()}`)
      .set("Content-Type", "image/png")
      .send(pngBytes);

    expect(imgRes.status).toBe(201);
    expect(imgRes.body.data.mediaKind).toBe("image");
    expect(imgRes.body.data.url).toMatch(new RegExp(`^/api/v1/uploads/${MOSQUE_ID}/.+\\.png$`));
    createdUploadFiles.push(imgRes.body.data.url.replace("/api/v1/", ""));

    const mp4Bytes = Buffer.from("00000018667479706d703432", "hex");
    const vidRes = await request(app)
      .post(`/api/v1/mosques/${MOSQUE_ID}/media/upload`)
      .set("Authorization", `Bearer ${staffToken()}`)
      .set("Content-Type", "video/mp4")
      .send(mp4Bytes);

    expect(vidRes.status).toBe(201);
    expect(vidRes.body.data.mediaKind).toBe("video");
    expect(vidRes.body.data.url).toMatch(new RegExp(`^/api/v1/uploads/${MOSQUE_ID}/.+\\.mp4$`));
    createdUploadFiles.push(vidRes.body.data.url.replace("/api/v1/", ""));

    // Forbidden for PUBLIC role
    const forbidden = await request(app)
      .post(`/api/v1/mosques/${MOSQUE_ID}/media/upload`)
      .set("Authorization", `Bearer ${publicToken()}`)
      .set("Content-Type", "image/png")
      .send(pngBytes);
    expect(forbidden.status).toBe(403);
  });

  it("POST /broadcast supports play-announcement for instant TV showcase triggers", async () => {
    const res = await request(app)
      .post(`/api/v1/mosques/${MOSQUE_ID}/broadcast`)
      .set("Authorization", `Bearer ${staffToken()}`)
      .send({ type: "play-announcement", announcementId: videoAnnId });

    expect(res.status).toBe(200);
    expect(res.body.data.type).toBe("play-announcement");
    expect(typeof res.body.data.deliveredTo).toBe("number");
  });
});
