import express, { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { requireMinRole } from "../../middleware/rbac.js";
import { auditLog } from "../../middleware/audit.js";
import { AppError } from "../../middleware/error.js";
import { BRAND_IMAGES, MAX_IMAGE_BYTES, getBrand, readImage, removeImage, saveBrand, saveImage, type BrandImage } from "./brand.service.js";

/** The name, logos and browser icon of the whole site (/api/v1/brand). */
const router: IRouter = Router();
const IMAGE = `/images/:kind(${BRAND_IMAGES.join("|")})`;
const kindOf = (req: Request) => req.params.kind as BrandImage;

const answer =
  (work: (req: Request) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) =>
    work(req).then((data) => res.json({ success: true, data }), next);

const brandSchema = z.object({
  name: z.string().trim().min(1).max(40).regex(/^\P{Cc}+$/u, "The name must be one line").optional(),
  showName: z.boolean().optional(),
});

const readBody = express.raw({ type: () => true, limit: MAX_IMAGE_BYTES });

/** The body of the request is the picture itself. */
function readPicture(req: Request, res: Response, next: NextFunction) {
  readBody(req, res, (err?: unknown) => {
    const tooLarge = (err as { type?: string } | undefined)?.type === "entity.too.large";
    next(tooLarge ? new AppError(413, "FILE_TOO_LARGE", "This picture is larger than 1 MB. Send a smaller one.") : err);
  });
}

router.get("/", answer(getBrand));
router.get(IMAGE, async (req, res, next) => {
  try {
    const { type, version, file } = await readImage(kindOf(req));
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", req.query.v === version ? "public, max-age=31536000, immutable" : "no-cache");
    // An SVG may contain code. In an <img> it never runs, and this stops it when the file is opened by itself.
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    res.end(file);
  } catch (e) {
    next(e);
  }
});

const siteAdmin = [authenticate, requireMinRole("SUPER_ADMIN"), auditLog("brand.update", "setting")];
router.patch("/", siteAdmin, answer((req) => saveBrand(brandSchema.parse(req.body))));
router.put(IMAGE, siteAdmin, readPicture, answer((req) => saveImage(kindOf(req), req.body)));
router.delete(IMAGE, siteAdmin, answer((req) => removeImage(kindOf(req))));

export default router;
