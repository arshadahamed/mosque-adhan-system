import { NextRequest } from "next/server";
import { getRedirectUrl, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";

const SITE = "https://mawaqit.test";
const open = (path: string, cookie?: string) =>
  proxy(new NextRequest(SITE + path, { headers: cookie ? { cookie } : {} }));
const guarded = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

describe("opening a screen with a setup code", () => {
  it("remembers the code on the device and takes it out of the address", () => {
    const response = open("/mosques/al-noor?setup=01234567");
    expect(getRedirectUrl(response)).toBe(`${SITE}/mosques/al-noor`);
    const cookie = response.cookies.get("mosque_setup");
    expect(cookie).toMatchObject({ value: "01234567", httpOnly: true, sameSite: "lax", path: "/" });
    expect(cookie!.maxAge).toBeGreaterThan(90 * 24 * 60 * 60);
    // Screens in a mosque's own network are opened without https, where such a cookie would be lost.
    expect(cookie!.secure).toBeFalsy();
  });

  it("keeps the layout and the rest of the address", () => {
    expect(getRedirectUrl(open("/mosques/al-noor/classic?setup=01234567"))).toBe(`${SITE}/mosques/al-noor/classic`);
    expect(getRedirectUrl(open("/mosques/al-noor?simulate=adhan&setup=01234567"))).toBe(
      `${SITE}/mosques/al-noor?simulate=adhan`
    );
  });

  it("keeps the codes of other mosques", () => {
    const response = open("/mosques/al-noor?setup=01234567", "theme=dark; mosque_setup=76543210");
    expect(response.cookies.get("mosque_setup")?.value).toBe("01234567.76543210");
  });

  it("ignores a code that cannot be right, but still cleans the address", () => {
    const response = open("/mosques/al-noor?setup=hello");
    expect(getRedirectUrl(response)).toBe(`${SITE}/mosques/al-noor`);
    expect(response.cookies.get("mosque_setup")).toBeUndefined();
  });

  it("forgives spaces typed around the code", () => {
    expect(open("/mosques/al-noor?setup=%200123%204567").cookies.get("mosque_setup")?.value).toBe("01234567");
  });
});

describe("what the proxy looks at", () => {
  it("leaves screens without a code alone", () => {
    expect(guarded("/mosques/al-noor")).toBe(false);
    expect(guarded("/mosques/al-noor?simulate=adhan")).toBe(false);
    expect(guarded("/mosques/al-noor?setup=01234567")).toBe(true);
    expect(guarded("/mosques/al-noor/portrait?setup=01234567")).toBe(true);
  });

  it("still guards the dashboard", () => {
    expect(guarded("/dashboard")).toBe(true);
    expect(guarded("/dashboard/mosques/m1")).toBe(true);
    expect(getRedirectUrl(open("/dashboard/mosques"))).toBe(`${SITE}/login?from=%2Fdashboard%2Fmosques`);
    expect(getRedirectUrl(open("/dashboard", "refresh_token=x"))).toBeNull();
  });
});
