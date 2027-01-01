import { Suspense } from "react";
import { AuthAside } from "@/components/auth/auth-aside";
import { BrandLink } from "@/components/layout/brand-link";
import { LocaleSwitcher } from "@/components/ui/locale-switcher";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    // These pages are written in English only, so they read left to right in every language.
    <div lang="en" dir="ltr" className="grid min-h-dvh bg-background text-foreground lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <AuthAside />

      <div className="flex min-w-0 flex-col px-5 py-4 sm:px-8 lg:py-6">
        <header className="flex items-center justify-between gap-3">
          <BrandLink className="lg:invisible" />
          <div className="flex items-center gap-2">
            <LocaleSwitcher className="h-11" />
            <ThemeToggle className="h-11 w-11" />
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-[28rem] flex-1 flex-col justify-center py-6">
          <Suspense fallback={null}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}
