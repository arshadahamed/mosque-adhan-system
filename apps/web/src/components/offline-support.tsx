"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { startOfflineSupport } from "@/lib/offline";

/**
 * Saves this page on the device so it can start without internet. `kiosk` is for mosque screens:
 * they also save every layout and icon, and update themselves when nobody is watching.
 */
export function OfflineSupport({ kiosk = false }: { kiosk?: boolean }) {
  const pathname = usePathname();
  useEffect(() => {
    // Saved code would hide edits during development.
    if (process.env.NODE_ENV === "production") return startOfflineSupport({ page: pathname, kiosk });
  }, [pathname, kiosk]);

  return null;
}
