"use client";

import { Globe } from "lucide-react";
import { SUPPORTED_LOCALES, useLocale, type AppLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({ className }: { className?: string }) {
  const { locale, setLocale } = useLocale();

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2 h-9 text-sm font-medium text-foreground",
        className
      )}
    >
      <Globe className="h-3.5 w-3.5 text-primary shrink-0" />
      <select
        aria-label="Select interface language"
        value={locale}
        onChange={(e) => setLocale(e.target.value as AppLocale)}
        style={{ backgroundColor: "transparent" }}
        className="h-full cursor-pointer rounded-md text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {SUPPORTED_LOCALES.map((l) => (
          <option key={l.code} value={l.code} className="bg-card text-foreground">
            {l.label}
          </option>
        ))}
      </select>
    </div>
  );
}
