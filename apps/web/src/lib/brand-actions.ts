"use server";

import { updateTag } from "next/cache";
import { BRAND_TAG } from "@/lib/server-brand";

/** After a change, so that every page shows the new brand at once and not a minute later. */
export async function brandChanged() {
  updateTag(BRAND_TAG);
}
