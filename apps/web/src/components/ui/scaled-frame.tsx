"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shows a page, or a display screen given as children, at real TV resolution and shrinks it to
 * fit, so a preview matches the screen.
 */
export function ScaledFrame({
  src,
  children,
  title,
  portrait = false,
  className,
}: {
  src?: string;
  children?: ReactNode;
  title: string;
  portrait?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [w, h] = portrait ? [1080, 1920] : [1920, 1080];

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / w));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [w]);

  return (
    <div
      ref={box}
      className={cn("relative w-full overflow-hidden rounded-xl bg-black", portrait && "mx-auto max-w-[340px]", className)}
      style={{ aspectRatio: `${w} / ${h}` }}
    >
      {scale > 0 &&
        (src ? (
          <iframe
            src={src}
            title={title}
            className="absolute left-0 top-0 origin-top-left border-0"
            style={{ width: w, height: h, transform: `scale(${scale})` }}
          />
        ) : (
          <div
            role="img"
            aria-label={title}
            className="kiosk-frame absolute left-0 top-0 origin-top-left"
            style={{ width: w, height: h, transform: `scale(${scale})` }}
          >
            {children}
          </div>
        ))}
    </div>
  );
}
