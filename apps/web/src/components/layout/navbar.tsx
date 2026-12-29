"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuthStore } from "@/store/auth";
import { api, refreshAccessTokenSingleFlight } from "@/lib/api";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LocaleSwitcher } from "@/components/ui/locale-switcher";
import { buttonVariants } from "@/components/ui/button";
import { BrandLink } from "@/components/layout/brand-link";
import { useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { key: "navFindMosques", href: "/mosques" },
  { key: "navScreens", href: "/#screens" },
  { key: "navFeatures", href: "/#features" },
] as const;

export function Navbar() {
  const { user, accessToken, clear } = useAuthStore();
  const { t } = useLocale();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (user && !accessToken) {
      refreshAccessTokenSingleFlight().catch(() => {
        clear();
      });
    }
  }, [user, accessToken, clear]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Best-effort cookie clear
    }
    clear();
    setMobileOpen(false);
    window.location.href = "/";
  };

  const quietLink =
    "inline-flex h-11 items-center gap-2 rounded-xl px-4 text-[15px] font-medium text-muted-foreground transition-colors duration-200 hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer";

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b bg-[var(--navbar-bg)] backdrop-blur-xl transition-colors duration-200",
        scrolled ? "border-border" : "border-transparent"
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <BrandLink />

        <nav aria-label="Main" className="hidden items-center lg:flex">
          {NAV_LINKS.map((item) => {
            const active = item.href === "/mosques" && pathname?.startsWith("/mosques");
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(quietLink, active && "text-primary")}
              >
                {t[item.key]}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <LocaleSwitcher className="hidden h-11 lg:inline-flex" />
          <ThemeToggle className="h-11 w-11" />

          <div className="hidden items-center gap-1 md:flex">
            {user ? (
              <>
                <button type="button" onClick={handleLogout} className={quietLink}>
                  {t.signOut}
                </button>
                <Link href="/dashboard" className={buttonVariants()}>
                  {t.dashboard}
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className={quietLink}>
                  {t.signIn}
                </Link>
                <Link href="/register" className={buttonVariants()}>
                  {t.registerMosque}
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="site-menu"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="site-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden border-t border-border bg-card lg:hidden"
          >
            <div className="mx-auto max-w-6xl px-5 py-3 sm:px-8">
              <nav aria-label="Main" className="divide-y divide-border">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-12 items-center text-base font-medium text-foreground"
                  >
                    {t[item.key]}
                  </Link>
                ))}
                {user && (
                  <Link
                    href="/dashboard/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-12 items-center text-base font-medium text-foreground"
                  >
                    {t.profile}
                  </Link>
                )}
                <div className="flex min-h-14 items-center justify-between">
                  <span className="text-base text-muted-foreground">Language</span>
                  <LocaleSwitcher className="h-11" />
                </div>
              </nav>

              <div className="grid grid-cols-[auto_1fr] gap-3 border-t border-border py-4 md:hidden">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className={buttonVariants({ variant: "outline", size: "lg", className: "whitespace-nowrap px-5" })}
                    >
                      <LogOut className="h-4 w-4" />
                      {t.signOut}
                    </button>
                    <Link
                      href="/dashboard"
                      onClick={() => setMobileOpen(false)}
                      className={buttonVariants({ size: "lg", className: "whitespace-nowrap px-5" })}
                    >
                      {t.dashboard}
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className={buttonVariants({ variant: "outline", size: "lg", className: "whitespace-nowrap px-5" })}
                    >
                      {t.signIn}
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileOpen(false)}
                      className={buttonVariants({ size: "lg", className: "whitespace-nowrap px-5" })}
                    >
                      {t.registerMosque}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
