"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlarmClock,
  ArrowUpRight,
  Building2,
  Calendar,
  CalendarClock,
  ChevronRight,
  Code2,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Palette,
  Pencil,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Tv,
  Users,
  X,
} from "lucide-react";
import { useAuthStore } from "@/store/auth";
import { api } from "@/lib/api";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LocaleSwitcher } from "@/components/ui/locale-switcher";
import { NotificationBell } from "@/components/layout/notification-bell";
import { BrandMark, useBrand } from "@/components/brand";
import { ApprovalNotice } from "@/components/mosque/approval";
import { isApproved, screenPath, type Approval } from "@/lib/approval";
import { cn } from "@/lib/utils";

const NAV_GLOBAL = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, exact: true },
  { label: "Mosques", href: "/dashboard/mosques", icon: Building2, exact: false },
  { label: "Activity", href: "/dashboard/activity", icon: Activity, exact: false },
];

const NAV_ACCOUNT = [
  { label: "Account", href: "/dashboard/profile", icon: ShieldCheck, exact: false },
  { label: "API reference", href: "/api-docs", icon: Code2, exact: true },
  { label: "Public site", href: "/", icon: Globe, exact: true },
];

interface ActiveMosqueMeta {
  id: string;
  name: string;
  slug: string;
  status: string;
  city?: string;
  approval?: Approval;
  setupCode?: string;
}

function getActiveMosqueId(pathname: string): string | null {
  const m = pathname.match(/^\/dashboard\/mosques\/([^/]+)/);
  if (!m || m[1] === "new") return null;
  return m[1];
}

function getBreadcrumbLabel(pathname: string, mosqueName?: string): { crumbs: { label: string; href?: string }[] } {
  if (pathname === "/dashboard") {
    return { crumbs: [{ label: "Overview" }] };
  }
  if (pathname === "/dashboard/activity") {
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Activity" }] };
  }
  if (pathname === "/dashboard/users") {
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Users" }] };
  }
  if (pathname === "/dashboard/branding") {
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Branding" }] };
  }
  if (pathname === "/dashboard/profile") {
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Account" }] };
  }
  if (pathname === "/dashboard/mosques") {
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Mosques" }] };
  }
  if (pathname === "/dashboard/mosques/new") {
    return {
      crumbs: [
        { label: "Overview", href: "/dashboard" },
        { label: "Mosques", href: "/dashboard/mosques" },
        { label: "Add a mosque" },
      ],
    };
  }
  const activeId = getActiveMosqueId(pathname);
  if (activeId) {
    const suffix = pathname.slice(`/dashboard/mosques/${activeId}`.length);
    const sectionMap: Record<string, string> = {
      "": "Mosque home",
      "/display": "Live display",
      "/prayer-times": "Prayer timetable",
      "/config": "Adhan and iqamah",
      "/schedule": "Planned changes",
      "/announcements": "Announcements",
      "/events": "Events",
      "/flash-messages": "Ticker messages",
      "/staff": "Staff",
      "/gallery": "Gallery and QR",
      "/edit": "Mosque details",
    };
    const sectionLabel = sectionMap[suffix] ?? "Settings";
    return {
      crumbs: [
        { label: "Mosques", href: "/dashboard/mosques" },
        { label: mosqueName ?? "Mosque", href: `/dashboard/mosques/${activeId}` },
        ...(suffix ? [{ label: sectionLabel }] : []),
      ],
    };
  }
  return { crumbs: [{ label: "Dashboard" }] };
}

function NavItem({
  href,
  icon: Icon,
  label,
  collapsed,
  exact,
  onNavigate,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
  collapsed?: boolean;
  exact?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const isActive = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "mx-2.5 flex min-h-11 items-center gap-3 rounded-xl text-[15px] transition-colors",
        collapsed ? "justify-center px-2" : "px-3",
        isActive
          ? "bg-muted font-semibold text-primary"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
      )}
    >
      <Icon size={19} className="shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

function SidebarContent({
  collapsed,
  onClose,
  activeMosqueId,
  activeMosque,
}: {
  collapsed?: boolean;
  onClose?: () => void;
  activeMosqueId: string | null;
  activeMosque?: ActiveMosqueMeta;
}) {
  const { user, clear } = useAuthStore();
  const brand = useBrand();
  const router = useRouter();
  const pathname = usePathname();

  const initials = user?.email ? user.email.slice(0, 2).toUpperCase() : "??";
  const roleLabel =
    user?.role === "SUPER_ADMIN"
      ? "Super Admin"
      : user?.role === "MOSQUE_ADMIN"
        ? "Mosque Admin"
        : user?.role === "STAFF"
          ? "Staff"
          : "Member";

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // best-effort
    }
    clear();
    router.push("/login");
  };

  const mosqueNav = activeMosqueId
    ? [
        { label: "Mosque home", href: `/dashboard/mosques/${activeMosqueId}`, icon: Sparkles, exact: true },
        { label: "Live display", href: `/dashboard/mosques/${activeMosqueId}/display`, icon: Tv, exact: false },
        { label: "Prayer timetable", href: `/dashboard/mosques/${activeMosqueId}/prayer-times`, icon: AlarmClock, exact: false },
        { label: "Adhan and iqamah", href: `/dashboard/mosques/${activeMosqueId}/config`, icon: Settings, exact: false },
        { label: "Planned changes", href: `/dashboard/mosques/${activeMosqueId}/schedule`, icon: CalendarClock, exact: false },
        { label: "Announcements", href: `/dashboard/mosques/${activeMosqueId}/announcements`, icon: Megaphone, exact: false },
        { label: "Events", href: `/dashboard/mosques/${activeMosqueId}/events`, icon: Calendar, exact: false },
        { label: "Staff", href: `/dashboard/mosques/${activeMosqueId}/staff`, icon: Users, exact: false },
        { label: "Gallery and QR", href: `/dashboard/mosques/${activeMosqueId}/gallery`, icon: ImageIcon, exact: false },
        { label: "Mosque details", href: `/dashboard/mosques/${activeMosqueId}/edit`, icon: Pencil, exact: false },
      ]
    : [];

  return (
    <div className="admin-rail geometric-pattern-dark flex h-full flex-col text-foreground">
      {/* Brand Zone */}
      <div
        className={cn(
          "flex items-center justify-between gap-2.5 h-16 px-4 border-b border-border shrink-0",
          collapsed && "justify-center px-2"
        )}
      >
        <Link href="/dashboard" onClick={onClose} className="group flex min-w-0 items-center gap-2.5 text-xl font-semibold text-foreground">
          <BrandMark brand={brand} icon="mosque" on="dark" compact={collapsed} />
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted text-muted-foreground cursor-pointer"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Dashboard navigation" className="flex-1 py-4 space-y-1 overflow-y-auto">
        {NAV_GLOBAL.filter((item) => item.href !== "/dashboard/activity" || user?.role !== "PUBLIC").map((item) => {
          // Highlight "Mosques" only when on /dashboard/mosques or /dashboard/mosques/new
          const forceExact = item.href === "/dashboard/mosques" && Boolean(activeMosqueId);
          return (
            <NavItem
              key={item.href}
              {...item}
              exact={item.exact || forceExact}
              collapsed={collapsed}
              onNavigate={onClose}
            />
          );
        })}
        {user?.role === "SUPER_ADMIN" && (
          <NavItem
            href="/dashboard/users"
            icon={Users}
            label="Users"
            collapsed={collapsed}
            onNavigate={onClose}
          />
        )}
        {user?.role === "SUPER_ADMIN" && (
          <NavItem
            href="/dashboard/branding"
            icon={Palette}
            label="Branding"
            collapsed={collapsed}
            onNavigate={onClose}
          />
        )}

        {/* Contextual Active Mosque Workspace */}
        {activeMosqueId && (
          <div className="pt-4 mt-3 border-t border-border/80 space-y-1">
            {!collapsed && (
              <div className="px-5 pb-2 pt-1">
                <p className="truncate text-[15px] font-semibold text-foreground">
                  {activeMosque?.name ?? "Loading…"}
                </p>
                <p className="flex flex-wrap items-center justify-between gap-x-2 whitespace-nowrap text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-2 w-2 rounded-full",
                        activeMosque?.status === "ONLINE" ? "bg-emerald-400" : "bg-muted-foreground"
                      )}
                    />
                    {!isApproved(activeMosque)
                      ? activeMosque?.approval === "declined"
                        ? "Not approved"
                        : "Waiting for approval"
                      : activeMosque?.status === "ONLINE"
                        ? "Online"
                        : "Offline"}
                  </span>
                  {screenPath(activeMosque) && (
                    <a
                      href={screenPath(activeMosque)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      Open display <ArrowUpRight size={14} />
                    </a>
                  )}
                </p>
              </div>
            )}

            {mosqueNav.map((item) => (
              <NavItem
                key={item.href}
                {...item}
                collapsed={collapsed}
                onNavigate={onClose}
              />
            ))}
          </div>
        )}

        <div className="pt-4 mt-3 border-t border-border/80 space-y-1">
          {NAV_ACCOUNT.map((item) => (
            <NavItem
              key={item.href}
              {...item}
              collapsed={collapsed}
              onNavigate={onClose}
            />
          ))}
        </div>

        {/* Keep pathname referenced to guarantee active links re-evaluate */}
        <span className="sr-only">{pathname}</span>
      </nav>

      {/* User Row */}
      <div
        className={cn(
          "border-t border-border p-3 flex items-center gap-2.5 shrink-0",
          collapsed && "justify-center"
        )}
      >
        <div className="w-8 h-8 rounded-xl bg-primary/15 text-primary text-sm font-semibold flex items-center justify-center shrink-0 ring-1 ring-primary/20">
          {initials}
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground truncate">{user?.email}</p>
            <p className="text-[13px] font-semibold text-muted-foreground">
              {roleLabel}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          title="Log out"
          aria-label="Log out"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
        >
          <LogOut size={18} />
        </button>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const { accessToken } = useAuthStore();

  const activeMosqueId = getActiveMosqueId(pathname);

  // The content scrolls in its own box, which the browser does not take back to the top on a new page.
  const contentRef = useRef<HTMLElement>(null);
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  const { data: activeMosque } = useQuery({
    queryKey: ["mosque-sidebar", activeMosqueId],
    queryFn: async () => {
      const res = await api.get(`/mosques/${activeMosqueId}`);
      return res.data.data as ActiveMosqueMeta;
    },
    enabled: !!accessToken && !!activeMosqueId,
    staleTime: 60_000,
  });

  const { crumbs } = getBreadcrumbLabel(pathname, activeMosque?.name);

  return (
    <div className="flex h-screen bg-background text-foreground">
      {/* Full sidebar — lg+ */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0">
        <SidebarContent activeMosqueId={activeMosqueId} activeMosque={activeMosque} />
      </aside>

      {/* Icon-only rail — md to lg */}
      <aside className="hidden md:flex lg:hidden flex-col w-16 shrink-0">
        <SidebarContent collapsed activeMosqueId={activeMosqueId} activeMosque={activeMosque} />
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute left-0 top-0 bottom-0 w-72 shadow-2xl flex flex-col">
            <SidebarContent
              onClose={() => setMobileOpen(false)}
              activeMosqueId={activeMosqueId}
              activeMosque={activeMosque}
            />
          </aside>
        </div>
      )}

      {/* Content column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Sticky Top Command Bar */}
        <header className="flex items-center justify-between gap-3 h-16 px-4 lg:px-8 bg-background border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="md:hidden flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted cursor-pointer"
            >
              <Menu size={20} />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              {crumbs.map((c, idx) => (
                <div key={`${c.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                  {idx > 0 && <ChevronRight size={14} className="text-muted-foreground shrink-0" />}
                  {c.href ? (
                    <Link
                      href={c.href}
                      className="text-muted-foreground hover:text-foreground font-medium truncate transition-colors"
                    >
                      {c.label}
                    </Link>
                  ) : (
                    <span className="font-semibold text-foreground truncate">{c.label}</span>
                  )}
                </div>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/dashboard/mosques/new"
              className="hidden sm:inline-flex items-center h-10 gap-2 px-4 text-sm font-semibold rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <Plus size={14} /> Add mosque
            </Link>
            <LocaleSwitcher className="hidden md:inline-flex" />
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>

        {/* Page content */}
        <main ref={contentRef} className="relative flex-1 overflow-y-auto">
          <div className="px-4 py-7 sm:px-6 lg:px-10 lg:py-9 max-w-[1320px] mx-auto">
            {!isApproved(activeMosque) && (
              <div className="mb-7">
                <ApprovalNotice mosque={activeMosque} />
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
