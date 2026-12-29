import { cache } from "react";
import { DEFAULT_BRAND, readBrand, type Brand } from "@/lib/brand";
import { getServerApiBase } from "@/lib/server-api";

export const BRAND_TAG = "brand";
const PATIENCE_MS = 3000;

/**
 * Every page asks for this, the screens too, so it never fails and never takes long. The answer is
 * shared between visitors, and thrown away when a site administrator saves another one.
 */
export const getBrand = cache(async (): Promise<Brand> => {
  try {
    const res = await fetch(`${getServerApiBase()}/brand`, {
      next: { revalidate: 60, tags: [BRAND_TAG] },
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
    return res.ok ? readBrand((await res.json()).data) : DEFAULT_BRAND;
  } catch {
    return DEFAULT_BRAND;
  }
});
