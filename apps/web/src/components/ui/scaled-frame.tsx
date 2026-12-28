"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Renders a page at real TV resolution, then shrinks it to fit, so a preview matches the screen. */
export function ScaledFrame({
  src,
  title,
  portrait = false,
  className,
}: {
  src: string;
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
      {scale > 0 && (
        <iframe
          src={src}
          title={title}
          className="absolute left-0 top-0 origin-top-left border-0"
          style={{ width: w, height: h, transform: `scale(${scale})` }}
        />
      )}
    </div>
  );
}
