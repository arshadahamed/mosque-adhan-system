import { useId, type CSSProperties, type ReactNode } from "react";
import { ARCH, ARCH_INNER } from "@/components/display/kiosk-primitives";
import { cn } from "@/lib/utils";

/** The kiosk's mihrab as a window: whatever is inside is seen through the arch. */
export function ArchWindow({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  return (
    <div className={cn("relative", className)} style={style}>
      <svg aria-hidden="true" className="absolute h-0 w-0">
        <clipPath id={id} clipPathUnits="objectBoundingBox">
          <path d={ARCH} transform="scale(0.01)" />
        </clipPath>
      </svg>
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `url(#${id})` }}>
        {children}
      </div>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        <path d={ARCH} fill="none" stroke="#e2bc67" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        <path
          d={ARCH_INNER}
          fill="none"
          stroke="#f6e3b0"
          strokeOpacity="0.55"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
