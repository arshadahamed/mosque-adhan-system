"use client";

import { createContext, useContext } from "react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
import { DEFAULT_BRAND, logoOn, type Brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

const BrandContext = createContext<Brand>(DEFAULT_BRAND);

export const BrandProvider = BrandContext.Provider;
export const useBrand = () => useContext(BrandContext);

/**
 * The logo and the name. `on` says what is behind them: the page, which is light or dark as the
 * visitor likes, or a panel that always is one of the two.
 */
export function BrandMark({
  brand,
  icon,
  on = "page",
  compact = false,
}: {
  brand: Brand;
  /** Shown while there is no logo. */
  icon: Lottie3DIconName;
  on?: "page" | "light" | "dark";
  /** For a narrow place: the square browser icon instead of the logo, and no visible name. */
  compact?: boolean;
}) {
  if (compact) {
    const picture = brand.favicon ?? logoOn(on === "dark" ? "dark" : "light", brand);
    return (
      <>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- of any size, and SVG files too
          <img src={picture} alt="" className="h-9 w-9 shrink-0 object-contain" />
        ) : (
          <Lottie3DIcon name={icon} size={36} play="hover" />
        )}
        <span className="sr-only">{brand.name}</span>
      </>
    );
  }

  const logos = on === "page" ? ([["light", "dark:hidden"], ["dark", "hidden dark:block"]] as const) : ([[on, ""]] as const);
  const hasLogo = Boolean(brand.logoLight || brand.logoDark);
  const showName = brand.showName || !hasLogo;
  return (
    <>
      {hasLogo ? (
        logos.map(([background, className]) => (
          // eslint-disable-next-line @next/next/no-img-element -- of any size, and SVG files too
          <img
            key={background}
            src={logoOn(background, brand)!}
            alt={showName ? "" : brand.name}
            className={cn("h-9 w-auto max-w-44 shrink-0 object-contain", className)}
          />
        ))
      ) : (
        <Lottie3DIcon name={icon} size={36} play="hover" />
      )}
      {showName && <span className="truncate">{brand.name}</span>}
    </>
  );
}
