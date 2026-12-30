"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LottieLight, type LottieHandle } from "lottie-react";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
import { cn } from "@/lib/utils";

interface Lottie3DIconProps {
  name: Lottie3DIconName;
  /** Pixels, or any CSS length (kiosks size in `vh`/`vw`). */
  size?: number | string;
  className?: string;
  pedestal?: boolean;
  /**
   * `loop` keeps moving. `hover` plays once on arrival, then again when the nearest
   * `.group` (or the icon itself) is hovered. `still` never moves.
   */
  play?: "loop" | "hover" | "still";
}

/** Whether the icons below are drawn in the colours of the logo, as in the admin panel. */
export const BrandIcons = createContext(false);

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (cb: () => void) => {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** Below this the motion is not legible, so the still is drawn instead. */
const MIN_ANIMATED_PX = 28;

/** Decorative animated 3D icon. Always pair it with visible text. */
export function Lottie3DIcon({
  name,
  size = 72,
  className,
  pedestal = false,
  play = "loop",
}: Lottie3DIconProps) {
  const file = `/lottie/${useContext(BrandIcons) ? "brand/" : ""}${name}`;
  const boxRef = useRef<HTMLSpanElement>(null);
  const handle = useRef<LottieHandle>(null);
  const visible = useRef(false);
  const [readyFor, setReadyFor] = useState<Lottie3DIconName | null>(null);
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => true // The server and first paint draw the still.
  );
  const animated =
    play !== "still" && !reduced && !(typeof size === "number" && size < MIN_ANIMATED_PX);
  const ready = animated && readyFor === name;

  // Only spend frames on icons that are on screen.
  useEffect(() => {
    const box = boxRef.current;
    if (!animated || !box) return;
    const io = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting;
      if (play !== "loop") return;
      if (entry.isIntersecting) handle.current?.play();
      else handle.current?.pause();
    });
    io.observe(box);
    return () => io.disconnect();
  }, [animated, play]);

  useEffect(() => {
    const box = boxRef.current;
    if (!animated || play !== "hover" || !box) return;
    const target = box.closest(".group") ?? box;
    const replay = () => {
      handle.current?.stop();
      handle.current?.play();
    };
    target.addEventListener("pointerenter", replay);
    return () => target.removeEventListener("pointerenter", replay);
  }, [animated, play]);

  return (
    <span
      ref={boxRef}
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
        pedestal && "icon-pedestal",
        className
      )}
    >
      {!ready && (
        // The art fills 80% of the animation's artboard; match it so the swap is seamless.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${file}.webp`} alt="" draggable={false} className="h-[80%] w-[80%] object-contain" />
      )}
      {animated && (
        <LottieLight
          key={name}
          as="span"
          lottieRef={handle}
          src={`${file}.json`}
          loop={play === "loop"}
          autoplay
          className={cn("absolute inset-0 block", !ready && "opacity-0")}
          subscriptions={{
            ready: () => {
              setReadyFor(name);
              if (play === "loop" && !visible.current) handle.current?.pause();
            },
          }}
        />
      )}
    </span>
  );
}
