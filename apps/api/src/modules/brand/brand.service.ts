import { createHash } from "node:crypto";
import { prisma } from "../../config/db.js";
import { AppError } from "../../middleware/error.js";

export const DEFAULT_BRAND_NAME = "Minara";
export const BRAND_IMAGES = ["logo-light", "logo-dark", "favicon"] as const;
export type BrandImage = (typeof BRAND_IMAGES)[number];
export const MAX_IMAGE_BYTES = 1024 * 1024;

export interface Brand {
  name: string;
  /** Whether the name stands next to the logo. Many logos already contain it. */
  showName: boolean;
  logoLight: string | null;
  logoDark: string | null;
  favicon: string | null;
}

// Rows of the table "Setting". The pictures have rows of their own: the brand is read with every
// page, and the row that says which picture is in use must not carry the picture along.
const TEXT_KEY = "platform:brand";
const infoKey = (kind: BrandImage) => `platform:brand:${kind}`;
const fileKey = (kind: BrandImage) => `platform:brand:${kind}:file`;

interface StoredImage {
  type: string;
  version: string;
  data: string;
}

export async function getBrand(): Promise<Brand> {
  const rows = await prisma.setting.findMany({ where: { key: { in: [TEXT_KEY, ...BRAND_IMAGES.map(infoKey)] } } });
  const value = (key: string) => rows.find((r) => r.key === key)?.value as Record<string, unknown> | undefined;
  const address = (kind: BrandImage) => {
    const version = value(infoKey(kind))?.version;
    return version ? `/api/v1/brand/images/${kind}?v=${version}` : null;
  };
  return {
    name: (value(TEXT_KEY)?.name as string | undefined) ?? DEFAULT_BRAND_NAME,
    showName: (value(TEXT_KEY)?.showName as boolean | undefined) ?? true,
    logoLight: address("logo-light"),
    logoDark: address("logo-dark"),
    favicon: address("favicon"),
  };
}

/** For emails and the like, which must not fail because of a name. */
export const getBrandName = () => getBrand().then((b) => b.name, () => DEFAULT_BRAND_NAME);

export async function saveBrand(patch: { name?: string; showName?: boolean }): Promise<Brand> {
  const { name, showName } = { ...(await getBrand()), ...patch };
  const value = { name, showName };
  await prisma.setting.upsert({ where: { key: TEXT_KEY }, create: { key: TEXT_KEY, value }, update: { value } });
  return getBrand();
}

/**
 * An SVG is text: perhaps a declaration, a doctype and comments, and then <svg. Read from front to
 * back in steps, because one pattern for all of it can take hours on a file made for that.
 */
function isSvg(text: string): boolean {
  let rest = text.trimStart();
  for (;;) {
    let end: number;
    if (rest.startsWith("<!--")) end = rest.indexOf("-->", 4) + 3;
    else if (rest.startsWith("<?")) end = rest.indexOf("?>", 2) + 2;
    else if (/^<!doctype/i.test(rest)) end = /^[^>[]*(?:\[[^\]]*\]\s*)?>/.exec(rest)?.[0].length ?? 0;
    else return /^<svg[\s>]/i.test(rest);
    // Shorter than any of these can be: it has no end.
    if (end < 4) return false;
    rest = rest.slice(end).trimStart();
  }
}

/** Looks at the file itself, because its name and the browser can say anything. */
export function imageType(file: Buffer): string | null {
  const starts = (...bytes: number[]) => bytes.every((b, i) => file[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x00, 0x00, 0x01, 0x00)) return "image/x-icon";
  if (file.toString("latin1", 0, 4) === "RIFF" && file.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return isSvg(file.toString("utf8", 0, 16_384)) ? "image/svg+xml" : null;
}

export async function saveImage(kind: BrandImage, file: unknown): Promise<Brand> {
  const type = Buffer.isBuffer(file) ? imageType(file) : null;
  if (!type || (type === "image/x-icon" && kind !== "favicon")) {
    throw new AppError(
      400,
      "NOT_AN_IMAGE",
      kind === "favicon" ? "Send a PNG, SVG or ICO picture." : "Send a PNG, SVG, WebP or JPG picture."
    );
  }
  const data = (file as Buffer).toString("base64");
  const version = createHash("sha256").update(file as Buffer).digest("hex").slice(0, 16);
  const save = (key: string, value: object) =>
    prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  await prisma.$transaction([save(fileKey(kind), { type, version, data }), save(infoKey(kind), { version })]);
  return getBrand();
}

export async function removeImage(kind: BrandImage): Promise<Brand> {
  await prisma.setting.deleteMany({ where: { key: { in: [infoKey(kind), fileKey(kind)] } } });
  return getBrand();
}

export async function readImage(kind: BrandImage) {
  const row = await prisma.setting.findUnique({ where: { key: fileKey(kind) } });
  if (!row) throw new AppError(404, "NOT_FOUND", "There is no such picture");
  const { type, version, data } = row.value as unknown as StoredImage;
  return { type, version, file: Buffer.from(data, "base64") };
}
