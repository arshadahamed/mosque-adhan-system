"use client";

import { LottieLight } from "lottie-react";
import { motion } from "framer-motion";
import { LOTTIE_3D_ICONS, type Lottie3DIconName } from "@/lib/lottie-3d-data";
import { cn } from "@/lib/utils";

interface Lottie3DIconProps {
  name: Lottie3DIconName;
  size?: number;
  className?: string;
  pedestal?: boolean;
}

export function Lottie3DIcon({
  name,
  size = 72,
  className,
  pedestal = true,
}: Lottie3DIconProps) {
  const animationData = LOTTIE_3D_ICONS[name];

  return (
    <motion.div
      whileHover={{ scale: 1.07, rotateY: 8, rotateX: -6 }}
      transition={{ type: "spring", stiffness: 280, damping: 20 }}
      style={{ width: size, height: size, perspective: 600 }}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
        pedestal &&
          "rounded-2xl border border-amber-500/20 bg-gradient-to-br from-emerald-500/10 via-transparent to-amber-500/10 shadow-inner backdrop-blur-sm",
        className
      )}
      aria-hidden="true"
    >
      <LottieLight
        src={animationData}
        loop
        autoplay
        className="h-full w-full"
      />
    </motion.div>
  );
}
