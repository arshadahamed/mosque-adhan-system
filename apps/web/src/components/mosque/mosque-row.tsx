"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { OnlineSwitch, type SwitchedMosque } from "@/components/mosque/online-switch";
import { isApproved } from "@/lib/approval";
import { cn } from "@/lib/utils";

export interface ListedMosque extends SwitchedMosque {
  slug: string;
  address?: string;
  city?: string;
  countryCode?: string;
}

const link =
  "inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[15px] font-medium text-primary underline-offset-4 hover:underline";

/** One mosque in a list: the whole row opens it, its switch and its screen are one press away. */
export function MosqueRow({ mosque, compact, children }: { mosque: ListedMosque; compact?: boolean; children?: ReactNode }) {
  const approved = isApproved(mosque);
  return (
    <li className="group relative grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-muted/50 lg:grid-cols-[auto_1fr_auto_auto]">
      <Lottie3DIcon name="mosque" size={48} play="hover" />
      <div className="min-w-0">
        <h3>
          <Link
            href={`/dashboard/mosques/${mosque.id}`}
            className="block truncate text-[17px] font-semibold text-foreground after:absolute after:inset-0 group-hover:text-primary"
          >
            {mosque.name}
          </Link>
        </h3>
        <p className="truncate text-[15px] text-muted-foreground">
          {[!compact && mosque.address, mosque.city, mosque.countryCode].filter(Boolean).join(", ")}
        </p>
      </div>
      <OnlineSwitch mosque={mosque} className="relative col-start-2 justify-self-start lg:col-start-auto lg:w-44" />
      <div className={cn("relative col-start-2 -ml-2 flex items-center lg:col-start-auto lg:ml-0 lg:justify-end", compact ? "lg:w-28" : "lg:w-72", !approved && !children && "hidden lg:flex")}>
        {approved && (
          <>
            <a href={`/mosques/${mosque.slug}`} target="_blank" rel="noopener noreferrer" className={link}>
              TV display <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            {!compact && (
              <a href={`/mosques/${mosque.slug}/mobile`} target="_blank" rel="noopener noreferrer" className={link}>
                Phone page <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            )}
          </>
        )}
        {children}
      </div>
    </li>
  );
}
