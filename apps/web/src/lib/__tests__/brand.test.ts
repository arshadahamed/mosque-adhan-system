import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND, checkPicture, logoOn, pageTitles, readBrand } from "@/lib/brand";

describe("the brand", () => {
  it("is Minara when the API says nothing usable", () => {
    for (const answer of [undefined, null, "x", {}, { name: "" }, { name: 5 }]) expect(readBrand(answer)).toEqual(DEFAULT_BRAND);
    expect(DEFAULT_BRAND.name).toBe("Minara");
  });

  it("takes over what the API says", () => {
    const brand = { name: "Noor", showName: false, logoLight: "/a", logoDark: null, favicon: "/b" };
    expect(readBrand(brand)).toEqual(brand);
  });

  it("uses one logo for both backgrounds when there is only one", () => {
    expect(logoOn("dark", { logoLight: "/light", logoDark: "/dark" })).toBe("/dark");
    expect(logoOn("light", { logoLight: "/light", logoDark: "/dark" })).toBe("/light");
    expect(logoOn("dark", { logoLight: "/light", logoDark: null })).toBe("/light");
    expect(logoOn("light", { logoLight: null, logoDark: "/dark" })).toBe("/dark");
    expect(logoOn("light", { logoLight: null, logoDark: null })).toBeNull();
  });

  it("is in the titles", () => {
    expect(pageTitles("Minara")).toEqual({ default: "Minara: prayer times for your mosque", template: "%s | Minara" });
  });
});

describe("a picture somebody chooses", () => {
  const file = (name: string, type: string, size = 10) => ({ name, type, size });

  it("may be a common picture of up to 1 MB", () => {
    for (const type of ["image/png", "image/svg+xml", "image/webp", "image/jpeg"]) expect(checkPicture("logo-light", file("a", type))).toBeNull();
    for (const type of ["image/png", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon"]) expect(checkPicture("favicon", file("a", type))).toBeNull();
    expect(checkPicture("logo-light", file("a", "image/png", 1024 * 1024))).toBeNull();
  });

  it("is refused with a reason otherwise", () => {
    expect(checkPicture("logo-dark", file("a.pdf", "application/pdf"))).toMatch(/PNG, SVG, WebP or JPG/);
    expect(checkPicture("logo-dark", file("a.ico", "image/x-icon"))).toMatch(/PNG, SVG, WebP or JPG/);
    expect(checkPicture("favicon", file("a.gif", "image/gif"))).toMatch(/PNG, SVG or ICO/);
    expect(checkPicture("favicon", file("a.png", "image/png", 1024 * 1024 + 1))).toMatch(/1 MB/);
  });
});
