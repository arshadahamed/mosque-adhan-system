"use client";

import Link from "next/link";
import { BrandMark, useBrand } from "@/components/brand";
import { cn } from "@/lib/utils";

export function BrandLink({ on, className }: { on?: "dark"; className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-xl font-semibold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <BrandMark brand={useBrand()} icon="crescent" on={on} />
    </Link>
  );
}
