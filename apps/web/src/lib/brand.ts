/** The name, logos and browser icon of the site. A site administrator changes them under Branding. */
export interface Brand {
  name: string;
  /** Whether the name stands next to the logo. Many logos already contain it. */
  showName: boolean;
  logoLight: string | null;
  logoDark: string | null;
  favicon: string | null;
}

export type BrandPicture = "logo-light" | "logo-dark" | "favicon";

export const DEFAULT_BRAND: Brand = { name: "Minara", showName: true, logoLight: null, logoDark: null, favicon: null };

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

export function readBrand(answer: unknown): Brand {
  const said = (answer && typeof answer === "object" ? answer : {}) as Record<string, unknown>;
  return {
    name: text(said.name) ?? DEFAULT_BRAND.name,
    showName: said.showName !== false,
    logoLight: text(said.logoLight),
    logoDark: text(said.logoDark),
    favicon: text(said.favicon),
  };
}

/** With only one logo, it is used on both backgrounds. */
export const logoOn = (background: "light" | "dark", { logoLight, logoDark }: Pick<Brand, "logoLight" | "logoDark">) =>
  background === "dark" ? (logoDark ?? logoLight) : (logoLight ?? logoDark);

export const pageTitles = (name: string) => ({ default: `${name}: prayer times for your mosque`, template: `%s | ${name}` });

const LOGO_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];
const ICON_TYPES = ["image/png", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon"];
/** For the browser's file window. Some systems do not know the type of an .ico file, only its ending. */
export const ACCEPTED: Record<BrandPicture, string> = {
  "logo-light": LOGO_TYPES.join(","),
  "logo-dark": LOGO_TYPES.join(","),
  favicon: [...ICON_TYPES, ".ico"].join(","),
};

/** Why a chosen file cannot be used, or null. The API checks the file itself again. */
export function checkPicture(kind: BrandPicture, file: { name: string; type: string; size: number }): string | null {
  const type = file.type || (/\.ico$/i.test(file.name) ? "image/x-icon" : "");
  if (kind === "favicon" && !ICON_TYPES.includes(type)) return "Choose a PNG, SVG or ICO picture.";
  if (kind !== "favicon" && !LOGO_TYPES.includes(type)) return "Choose a PNG, SVG, WebP or JPG picture.";
  if (file.size > 1024 * 1024) return "This picture is larger than 1 MB. Choose a smaller one.";
  return null;
}
