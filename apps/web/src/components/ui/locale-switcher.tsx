"use client";

import { Globe } from "lucide-react";
import { SUPPORTED_LOCALES, useLocale, type AppLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({ className }: { className?: string }) {
  const { locale, setLocale } = useLocale();

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2 h-9 text-xs font-bold text-foreground",
        className
      )}
    >
      <Globe className="h-3.5 w-3.5 text-primary shrink-0" />
      <select
        aria-label="Select interface language"
        value={locale}
        onChange={(e) => setLocale(e.target.value as AppLocale)}
        className="bg-transparent text-xs font-bold text-foreground focus:outline-none cursor-pointer pr-1"
      >
        {SUPPORTED_LOCALES.map((l) => (
          <option key={l.code} value={l.code} className="bg-card text-foreground">
            {l.short} · {l.label}
          </option>
        ))}
      </select>
    </div>
  );
}
