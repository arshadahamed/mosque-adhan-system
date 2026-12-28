"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Sparkles,
  User,
  X,
  Compass,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuthStore } from "@/store/auth";
import { api, refreshAccessTokenSingleFlight } from "@/lib/api";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LocaleSwitcher } from "@/components/ui/locale-switcher";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { key: "navHorology", href: "/#prayer-times" },
  { key: "navCapabilities", href: "/#features" },
  { key: "navTvStudio", href: "/#display-preview" },
  { key: "navCommunity", href: "/#community" },
  { key: "navFindMosques", href: "/mosques" },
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

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full transition-all duration-300",
        scrolled
          ? "border-b border-border/90 bg-[var(--navbar-bg)] shadow-sm backdrop-blur-xl"
          : "border-b border-border/40 bg-[var(--navbar-bg)] backdrop-blur-md"
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link href="/" className="group flex items-center gap-2.5 shrink-0">
          <Lottie3DIcon name="crescent" size={38} pedestal={false} />
          <div className="flex flex-col">
            <span className="text-sm font-black tracking-[0.2em] uppercase text-foreground group-hover:text-primary transition-colors">
              Mawaqit
            </span>
            <span className="text-[10px] font-medium tracking-[0.16em] uppercase text-muted-foreground leading-none">
              Smart Sanctuary
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/mosques"
                ? pathname?.startsWith("/mosques")
                : false;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/12 text-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
              >
                {t[item.key]}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <LocaleSwitcher className="hidden xl:inline-flex" />
          <ThemeToggle showLabel className="hidden sm:inline-flex" />
          <ThemeToggle className="sm:hidden" />

          {user ? (
            <div className="hidden md:flex items-center gap-2">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/40 hover:bg-muted transition-all"
              >
                <LayoutDashboard className="h-3.5 w-3.5 text-primary" />
                {t.dashboard}
              </Link>
              <Link
                href="/dashboard/profile"
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
              >
                <User className="h-3.5 w-3.5" />
                {t.profile}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.signOut}
              </button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
              >
                <LogIn className="h-3.5 w-3.5 text-primary" />
                {t.signIn}
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#b8892d] via-[#d8ad4e] to-[#c4963a] px-4 py-2 text-xs font-bold text-[#09120f] shadow-sm transition-all hover:brightness-105 hover:shadow-md"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t.registerMosque}
              </Link>
            </div>
          )}

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="lg:hidden overflow-hidden border-t border-border bg-card/95 backdrop-blur-xl"
          >
            <div className="mx-auto max-w-7xl space-y-3 px-4 py-4">
              <div className="grid gap-1">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors"
                  >
                    <span>{t[item.key]}</span>
                    <Compass className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                ))}
              </div>

              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-muted-foreground">Language / RTL</span>
                <LocaleSwitcher />
              </div>

              <div className="gold-divider" />

              {user ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground"
                  >
                    <LayoutDashboard className="h-3.5 w-3.5" />
                    {t.dashboard}
                  </Link>
                  <Link
                    href="/dashboard/profile"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-xs font-semibold text-foreground"
                  >
                    <User className="h-3.5 w-3.5" />
                    {t.profile}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-500"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {t.signOut}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs font-semibold text-foreground"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    {t.signIn}
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#b8892d] via-[#d8ad4e] to-[#c4963a] px-4 py-2.5 text-xs font-bold text-[#09120f]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {t.registerMosque}
                  </Link>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
