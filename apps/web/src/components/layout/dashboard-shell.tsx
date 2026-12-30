"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  Building2,
  ChevronRight,
  LayoutDashboard,
  Menu,
  Palette,
  Plus,
  Users,
  X,
} from "lucide-react";
import { useAuthStore } from "@/store/auth";
import { api } from "@/lib/api";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { BrandIcons } from "@/components/ui/lottie-3d-icon";
import { buttonVariants } from "@/components/ui/button";
import { AccountMenu } from "@/components/layout/account-menu";
import { MOSQUE_PAGES, MosqueNav } from "@/components/layout/mosque-nav";
import { NotificationBell } from "@/components/layout/notification-bell";
import { BrandMark, useBrand } from "@/components/brand";
import { ApprovalNotice } from "@/components/mosque/approval";
import { isApproved, screenPath, type Approval } from "@/lib/approval";
import { cn } from "@/lib/utils";

const AREAS = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Mosques", href: "/dashboard/mosques", icon: Building2 },
  { label: "Activity", href: "/dashboard/activity", icon: Activity, hiddenFrom: "PUBLIC" },
  { label: "Users", href: "/dashboard/users", icon: Users, only: "SUPER_ADMIN" },
  { label: "Branding", href: "/dashboard/branding", icon: Palette, only: "SUPER_ADMIN" },
];

interface ActiveMosque {
  id: string;
  name: string;
  slug: string;
  status: string;
  approval?: Approval;
  setupCode?: string;
}

function getActiveMosqueId(pathname: string): string | null {
  const m = pathname.match(/^\/dashboard\/mosques\/([^/]+)/);
  if (!m || m[1] === "new") return null;
  return m[1];
}

interface Crumb {
  label: string;
  href?: string;
}

function crumbsFor(pathname: string, mosqueName?: string): Crumb[] {
  const mosqueId = getActiveMosqueId(pathname);
  if (mosqueId) {
    const base = `/dashboard/mosques/${mosqueId}`;
    const path = pathname.slice(base.length);
    const page = MOSQUE_PAGES.flatMap((group) => group.pages).find((p) => p.path === path);
    return [
      { label: "Mosques", href: "/dashboard/mosques" },
      { label: mosqueName ?? "Mosque", href: path ? base : undefined },
      ...(path ? [{ label: page?.label ?? (path === "/flash-messages" ? "Ticker messages" : "Settings") }] : []),
    ];
  }
  if (pathname === "/dashboard/mosques/new") {
    return [{ label: "Mosques", href: "/dashboard/mosques" }, { label: "Add a mosque" }];
  }
  if (pathname === "/dashboard/profile") return [{ label: "Account and security" }];
  return [{ label: AREAS.find((a) => a.href === pathname)?.label ?? "Dashboard" }];
}

/** The areas of the panel. `wide` is the list in the phone menu, where the bar has the room for itself. */
function AreaNav({ wide, onNavigate }: { wide?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const role = useAuthStore((s) => s.user?.role);
  return (
    <nav aria-label="Main menu" className={cn("blue-panel shrink-0 overflow-y-auto p-2", wide ? "w-full flex-1" : "w-[5.5rem]")}>
      <ul className="space-y-1">
        {AREAS.filter((a) => (!a.only || a.only === role) && a.hiddenFrom !== role).map(({ label, href, icon: Icon }) => {
          const here = href === "/dashboard" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={pathname === href ? "page" : undefined}
                className={cn(
                  "flex items-center rounded-xl font-medium transition-colors",
                  wide ? "min-h-12 gap-3 px-4 text-base" : "min-h-16 flex-col justify-center gap-1.5 text-[13px]",
                  here ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
                )}
              >
                <Icon size={wide ? 20 : 22} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The mosque that is open: how it stands, its screen and all its pages. */
function MosquePanel({ id, mosque, onNavigate }: { id: string; mosque?: ActiveMosque; onNavigate?: () => void }) {
  const screen = screenPath(mosque);
  const online = mosque?.status === "ONLINE";
  const state = isApproved(mosque)
    ? online
      ? "Online"
      : "Offline"
    : mosque?.approval === "declined"
      ? "Not approved"
      : "Waiting for approval";
  return (
    <div className="flex w-60 shrink-0 flex-col overflow-y-auto border-r border-border bg-card">
      <div className="border-b border-border px-5 pb-4 pt-5">
        <p className="line-clamp-2 text-base font-semibold leading-snug text-foreground">{mosque?.name ?? "Loading…"}</p>
        {mosque && (
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <span
              aria-hidden="true"
              className={cn(
                "h-2.5 w-2.5 rounded-full",
                !isApproved(mosque) ? "bg-accent" : online ? "bg-primary" : "border-2 border-muted-foreground"
              )}
            />
            {state}
          </p>
        )}
        {screen && (
          <a
            href={screen}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3 w-full")}
          >
            Open display <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        )}
      </div>
      <MosqueNav mosqueId={id} withHome onNavigate={onNavigate} className="space-y-4 px-2 py-4" />
    </div>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const brand = useBrand();
  const accessToken = useAuthStore((s) => s.accessToken);
  const drawer = useRef<HTMLDialogElement>(null);
  const closeDrawer = () => drawer.current?.close();

  const mosqueId = getActiveMosqueId(pathname);

  // The content scrolls in its own box, which the browser does not take back to the top on a new page.
  const contentRef = useRef<HTMLElement>(null);
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  const { data: mosque } = useQuery({
    queryKey: ["mosque-sidebar", mosqueId],
    queryFn: async () => (await api.get(`/mosques/${mosqueId}`)).data.data as ActiveMosque,
    enabled: !!accessToken && !!mosqueId,
    staleTime: 60_000,
  });

  const crumbs = crumbsFor(pathname, mosque?.name);
  const logo = (
    <Link href="/dashboard" className="flex min-h-11 shrink-0 items-center gap-2.5 text-xl font-semibold text-foreground">
      <BrandMark brand={brand} icon="mosque" />
    </Link>
  );

  return (
    <BrandIcons value={true}>
      <div className="flex h-dvh flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-3 sm:px-5">
          <button
            type="button"
            onClick={() => drawer.current?.showModal()}
            aria-label="Open menu"
            className={cn(
              "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-foreground hover:bg-muted",
              mosqueId ? "lg:hidden" : "md:hidden"
            )}
          >
            <Menu size={22} aria-hidden="true" />
          </button>
          {logo}
          <nav aria-label="Where you are" className="ml-3 hidden min-w-0 border-l border-border pl-5 md:block">
            <ol className="flex min-w-0 items-center gap-1.5 text-[15px]">
              {crumbs.map(({ label, href }, i) => (
                <li key={label} className="flex min-w-0 items-center gap-1.5">
                  {i > 0 && <ChevronRight size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />}
                  {href ? (
                    <Link href={href} className="truncate text-muted-foreground transition-colors hover:text-primary">
                      {label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="truncate font-semibold text-foreground">{label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {!mosqueId && pathname !== "/dashboard/mosques/new" && (
              <Link
                href="/dashboard/mosques/new"
                className={cn(buttonVariants({ size: "sm" }), "mr-1 hidden md:inline-flex")}
              >
                <Plus size={16} aria-hidden="true" /> Add mosque
              </Link>
            )}
            <NotificationBell />
            <ThemeToggle className="hidden h-10 w-10 border-transparent bg-transparent shadow-none [--color-amber-300:var(--gold-ink)] [--color-amber-600:var(--gold-ink)] sm:inline-flex" />
            <AccountMenu />
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <div className="hidden md:flex">
            <AreaNav />
          </div>
          {mosqueId && (
            <div className="hidden lg:flex">
              <MosquePanel id={mosqueId} mosque={mosque} />
            </div>
          )}

          <main ref={contentRef} className="relative min-w-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
              {!isApproved(mosque) && (
                <div className="mb-7">
                  <ApprovalNotice mosque={mosque} />
                </div>
              )}
              {children}
            </div>
          </main>
        </div>
      </div>

      <dialog
        ref={drawer}
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && closeDrawer()}
        className={cn(
          "admin-drawer m-0 h-dvh max-h-none max-w-[calc(100vw-1.5rem)] bg-card text-foreground backdrop:bg-black/55",
          mosqueId ? "w-[20.5rem]" : "w-72"
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border pl-4 pr-2">
            {logo}
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Close menu"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-foreground hover:bg-muted"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="flex min-h-0 flex-1">
            <AreaNav wide={!mosqueId} onNavigate={closeDrawer} />
            {mosqueId && <MosquePanel id={mosqueId} mosque={mosque} onNavigate={closeDrawer} />}
          </div>
        </div>
      </dialog>
    </BrandIcons>
  );
}
