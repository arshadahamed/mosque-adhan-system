"use client";

import { useEffect } from "react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { u, ut } from "@/components/display/kiosk-theme";

const LOOK_AGAIN_MS = 60_000;

/**
 * No such mosque, or not open to this TV. A TV has no keyboard and nobody in front of it, so the
 * screen opens by itself as soon as it can, for example once a declined mosque has asked again.
 */
export default function ScreenNotFound() {
  useEffect(() => {
    const timer = setInterval(async () => {
      const page = await fetch(window.location.href, { cache: "no-store" }).catch(() => null);
      if (page?.ok) window.location.reload();
    }, LOOK_AGAIN_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="kiosk-root flex h-full flex-col items-center justify-center overflow-y-auto text-center" style={{ padding: u(4), gap: u(1.6) }}>
      <Lottie3DIcon name="mosque" play="still" size={u(14)} />
      <h1 className="font-semibold leading-tight" style={{ fontSize: ut(4) }}>
        This screen is not open
      </h1>
      <p className="max-w-[46ch] text-pretty" style={{ fontSize: ut(2), lineHeight: 1.45 }}>
        Check the address. If your mosque is new, use the TV address from its page in the dashboard. It ends with
        ?setup= and eight digits.
      </p>
      <p className="opacity-75" style={{ fontSize: ut(1.6) }}>
        This screen looks again every minute.
      </p>
    </div>
  );
}
