"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlarmClock,
  ArrowUpRight,
  Building2,
  Calendar,
  ChevronRight,
  Code2,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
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
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

const NAV_GLOBAL = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, exact: true },
  { label: "All Mosques", href: "/dashboard/mosques", icon: Building2, exact: false },
  { label: "Activity & Audit", href: "/dashboard/activity", icon: Activity, exact: false },
];

const NAV_ACCOUNT = [
  { label: "Account & 2FA", href: "/dashboard/profile", icon: ShieldCheck, exact: false },
  { label: "OpenAPI Reference", href: "/api-docs", icon: Code2, exact: true },
  { label: "Public Site", href: "/", icon: Globe, exact: true },
];

interface ActiveMosqueMeta {
  id: string;
  name: string;
  slug: string;
  status: string;
  city?: string;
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
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Activity & Audit" }] };
  }
  if (pathname === "/dashboard/users") {
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Platform Users" }] };
  }
  if (pathname === "/dashboard/profile") {
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Account & 2FA" }] };
  }
  if (pathname === "/dashboard/mosques") {
    return { crumbs: [{ label: "Overview", href: "/dashboard" }, { label: "Mosques" }] };
  }
  if (pathname === "/dashboard/mosques/new") {
    return {
      crumbs: [
        { label: "Overview", href: "/dashboard" },
        { label: "Mosques", href: "/dashboard/mosques" },
        { label: "Register Mosque" },
      ],
    };
  }
  const activeId = getActiveMosqueId(pathname);
  if (activeId) {
    const suffix = pathname.slice(`/dashboard/mosques/${activeId}`.length);
    const sectionMap: Record<string, string> = {
      "": "Command Hub",
      "/display": "Live Display Studio",
      "/prayer-times": "Prayer Timetable",
      "/config": "Adhan & Iqamah Config",
      "/announcements": "Media Broadcasts & Flash",
      "/events": "Community Events",
      "/staff": "Staff & Access",
      "/gallery": "Gallery & QR Kit",
      "/edit": "Edit Details",
    };
    const sectionLabel = sectionMap[suffix] ?? "Workspace";
    return {
      crumbs: [
        { label: "Mosques", href: "/dashboard/mosques" },
        { label: mosqueName ?? "Sanctuary", href: `/dashboard/mosques/${activeId}` },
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
        "flex items-center gap-3 py-2 rounded-xl mx-2 text-sm transition-all",
        collapsed ? "justify-center px-2 mx-1.5" : "px-3",
        isActive
          ? "bg-primary/12 text-primary font-semibold shadow-xs ring-1 ring-primary/20"
          : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
      )}
    >
      <Icon size={17} className="shrink-0" />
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
        { label: "Command Hub", href: `/dashboard/mosques/${activeMosqueId}`, icon: Sparkles, exact: true },
        { label: "Live Display Studio", href: `/dashboard/mosques/${activeMosqueId}/display`, icon: Tv, exact: false },
        { label: "Prayer Timetable", href: `/dashboard/mosques/${activeMosqueId}/prayer-times`, icon: AlarmClock, exact: false },
        { label: "Adhan & Iqamah", href: `/dashboard/mosques/${activeMosqueId}/config`, icon: Settings, exact: false },
        { label: "Media & Broadcasts", href: `/dashboard/mosques/${activeMosqueId}/announcements`, icon: Megaphone, exact: false },
        { label: "Community Events", href: `/dashboard/mosques/${activeMosqueId}/events`, icon: Calendar, exact: false },
        { label: "Staff & Access", href: `/dashboard/mosques/${activeMosqueId}/staff`, icon: Users, exact: false },
        { label: "Gallery & QR Kit", href: `/dashboard/mosques/${activeMosqueId}/gallery`, icon: ImageIcon, exact: false },
        { label: "Sanctuary Details", href: `/dashboard/mosques/${activeMosqueId}/edit`, icon: Pencil, exact: false },
      ]
    : [];

  return (
    <div className="flex flex-col h-full bg-card text-card-foreground">
      {/* Brand Zone */}
      <div
        className={cn(
          "flex items-center justify-between gap-2.5 h-16 px-4 border-b border-border shrink-0",
          collapsed && "justify-center px-2"
        )}
      >
        <Link href="/dashboard" onClick={onClose} className="flex items-center gap-2.5 min-w-0">
          <Lottie3DIcon name="crescent" size={30} pedestal={false} />
          {!collapsed && (
            <div className="min-w-0">
              <span className="block text-xs font-black tracking-[0.22em] text-foreground uppercase truncate">
                Mawaqit
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-widest text-[var(--islamic-gold)]">
                Admin Suite
              </span>
            </div>
          )}
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Dashboard navigation" className="flex-1 py-4 space-y-1 overflow-y-auto">
        {!collapsed && (
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground px-5 pb-1">
            Command Center
          </p>
        )}
        {NAV_GLOBAL.map((item) => {
          // Highlight "All Mosques" only when on /dashboard/mosques or /dashboard/mosques/new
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
            label="Platform Users"
            collapsed={collapsed}
            onNavigate={onClose}
          />
        )}

        {/* Contextual Active Mosque Workspace */}
        {activeMosqueId && (
          <div className="pt-4 mt-3 border-t border-border/80 space-y-1">
            {!collapsed && (
              <div className="mx-3 mb-2 rounded-xl border border-primary/20 bg-primary/6 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-primary">
                    Active Sanctuary
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 text-[10px] font-bold",
                      activeMosque?.status === "ONLINE"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        activeMosque?.status === "ONLINE" ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"
                      )}
                    />
                    {activeMosque?.status === "ONLINE" ? "Live" : "Offline"}
                  </span>
                </div>
                <p className="text-xs font-bold text-foreground truncate mt-0.5">
                  {activeMosque?.name ?? "Loading sanctuary…"}
                </p>
                {activeMosque?.slug && (
                  <div className="flex items-center gap-3 mt-1">
                    <a
                      href={`/mosques/${activeMosque.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--islamic-gold)] hover:underline"
                    >
                      Live TV <ArrowUpRight size={11} />
                    </a>
                    <a
                      href={`/mosques/${activeMosque.slug}/eid`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                    >
                      Eid TV <ArrowUpRight size={11} />
                    </a>
                  </div>
                )}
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
          {!collapsed && (
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground px-5 pb-1">
              Workspace
            </p>
          )}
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
          "border-t border-border p-3 flex items-center gap-2.5 shrink-0 bg-surface/60",
          collapsed && "justify-center"
        )}
      >
        <div className="w-8 h-8 rounded-xl bg-primary/15 text-primary text-xs font-black flex items-center justify-center shrink-0 ring-1 ring-primary/20">
          {initials}
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-foreground truncate">{user?.email}</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {roleLabel}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          title="Log out"
          aria-label="Log out"
          className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
        >
          <LogOut size={15} />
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
      <aside className="hidden lg:flex flex-col w-64 bg-card border-r border-border shrink-0">
        <SidebarContent activeMosqueId={activeMosqueId} activeMosque={activeMosque} />
      </aside>

      {/* Icon-only rail — md to lg */}
      <aside className="hidden md:flex lg:hidden flex-col w-16 bg-card border-r border-border shrink-0">
        <SidebarContent collapsed activeMosqueId={activeMosqueId} activeMosque={activeMosque} />
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute left-0 top-0 bottom-0 w-72 bg-card shadow-2xl flex flex-col border-r border-border">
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
        <header className="flex items-center justify-between gap-3 h-16 px-4 lg:px-8 bg-card/85 backdrop-blur-md border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="md:hidden p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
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
                    <span className="font-bold text-foreground truncate">{c.label}</span>
                  )}
                </div>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/dashboard/mosques/new"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition-opacity shadow-xs"
            >
              <Plus size={14} /> Add Mosque
            </Link>
            <LocaleSwitcher className="hidden md:inline-flex" />
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          <div className="px-4 py-6 sm:px-6 lg:px-8 max-w-[1360px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
