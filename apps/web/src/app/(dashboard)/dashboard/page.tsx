"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  Activity,
  AlarmClock,
  ArrowUpRight,
  BarChart3,
  Building2,
  Calendar,
  Cpu,
  Heart,
  Megaphone,
  Plus,
  Power,
  ShieldCheck,
  Smartphone,
  Tv,
  Wifi,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

interface DashboardMosque {
  id: string;
  slug: string;
  name: string;
  city: string;
  countryCode: string;
  status: "ONLINE" | "OFFLINE";
  timezone?: string;
}

interface AuditLogEntry {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  createdAt: string;
  actor?: {
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    role: string;
  } | null;
}

interface OverviewStats {
  totalMosques: number;
  onlineMosques: number;
  offlineMosques: number;
  totalAnnouncements: number;
  enabledAnnouncements: number;
  activeFlashMessages: number;
  upcomingEvents: number;
  totalImages: number;
  scheduledYears: number;
  connectedScreens: number;
  recentAuditLogs: AuditLogEntry[];
}

interface PlatformAnalytics {
  mosques: {
    total: number;
    online: number;
    offline: number;
    scheduledCoveragePct: number;
  };
  users: {
    total: number;
    verified: number;
    twoFactorEnabled: number;
    twoFactorPct: number;
    activeSessions: number;
  } | null;
  engagement: {
    totalFavorites: number;
    connectedSseScreens: number;
  };
  popularMosques: Array<{
    id: string;
    slug: string;
    name: string;
    city: string;
    countryCode: string;
    favorites: number;
    announcements: number;
    events: number;
    schedules: number;
  }>;
  system: {
    uptimeSec: number;
    heapUsedMb: number;
    nodeVersion: string;
  };
}

function actionBadgeTone(action: string): string {
  if (action.includes("DELETE") || action.includes("REMOVE") || action.includes("CLEAR")) {
    return "bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/25";
  }
  if (action.includes("CREATE") || action.includes("ADD") || action.includes("GENERATE")) {
    return "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25";
  }
  if (action.includes("BROADCAST")) {
    return "bg-amber-500/15 text-[var(--islamic-gold)] border-amber-500/30";
  }
  return "bg-primary/12 text-primary border-primary/25";
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function DashboardPage() {
  const { accessToken, user } = useAuthStore();
  const queryClient = useQueryClient();

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["dashboard-overview-stats"],
    queryFn: async () => {
      const res = await api.get("/mosques/stats/overview");
      return res.data.data as OverviewStats;
    },
    enabled: !!accessToken,
    refetchInterval: 20_000,
  });

  const { data: mosquesData, isLoading: mosquesLoading } = useQuery({
    queryKey: ["dashboard-mosques"],
    queryFn: async () => {
      const res = await api.get("/mosques?limit=50");
      return res.data.data as DashboardMosque[];
    },
    enabled: !!accessToken,
  });

  const { data: platformSettings } = useQuery({
    queryKey: ["platform-global-settings"],
    queryFn: async () => {
      const res = await api.get("/settings");
      return res.data.data as { bannerText?: string };
    },
    enabled: !!accessToken,
    staleTime: 60_000,
  });

  const { data: analytics } = useQuery({
    queryKey: ["platform-analytics-overview"],
    queryFn: async () => {
      const res = await api.get("/analytics/overview");
      return res.data.data as PlatformAnalytics;
    },
    enabled: !!accessToken,
    refetchInterval: 30_000,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, nextStatus }: { id: string; nextStatus: "ONLINE" | "OFFLINE" }) => {
      await api.patch(`/mosques/${id}`, { status: nextStatus });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dashboard-mosques"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-overview-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-mosques"] });
    },
  });

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const total = stats?.totalMosques ?? mosquesData?.length ?? 0;
  const online =
    stats?.onlineMosques ?? mosquesData?.filter((m) => m.status === "ONLINE").length ?? 0;

  return (
    <div className="space-y-6">
      {platformSettings?.bannerText && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex items-center gap-3 text-xs sm:text-sm font-semibold text-foreground">
          <Megaphone size={16} className="text-[var(--islamic-gold)] shrink-0" />
          <span>{platformSettings.bannerText}</span>
        </div>
      )}
      {/* Command Header */}
      <div className="sanctuary-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-primary/10 blur-3xl"
        />
        <div className="flex items-center gap-4 relative">
          <Lottie3DIcon name="mosque" size={62} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                Command Center
              </h1>
              {user?.role && (
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/12 text-primary border border-primary/20">
                  {user.role.replace("_", " ")}
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              {today} · Manage Adhan timetables, live 4K mosque kiosks, staff & broadcasts.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 relative">
          <Link href="/dashboard/mosques/new" className={cn(buttonVariants(), "gap-1.5")}>
            <Plus size={16} /> Add Mosque
          </Link>
          <Link
            href="/dashboard/activity"
            className={cn(buttonVariants({ variant: "outline" }), "gap-1.5")}
          >
            <Activity size={15} /> Audit Log
          </Link>
        </div>
      </div>

      {/* 4 KPI Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="sanctuary-card rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Wifi size={22} />
          </div>
          <div className="min-w-0">
            {statsLoading && mosquesLoading ? (
              <Skeleton className="h-8 w-16 mb-1" />
            ) : (
              <p className="text-2xl font-black text-foreground">
                {online}
                <span className="text-sm font-semibold text-muted-foreground"> / {total}</span>
              </p>
            )}
            <p className="text-xs font-semibold text-muted-foreground">Mosques Online</p>
          </div>
        </div>

        <div className="sanctuary-card rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-primary/12 text-primary flex items-center justify-center shrink-0">
            <Tv size={22} />
          </div>
          <div className="min-w-0">
            {statsLoading ? (
              <Skeleton className="h-8 w-12 mb-1" />
            ) : (
              <div className="flex items-center gap-2">
                <p className="text-2xl font-black text-foreground">
                  {stats?.connectedScreens ?? 0}
                </p>
                {(stats?.connectedScreens ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    SSE Live
                  </span>
                )}
              </div>
            )}
            <p className="text-xs font-semibold text-muted-foreground">Connected TV Kiosks</p>
          </div>
        </div>

        <div className="sanctuary-card rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-[var(--islamic-gold)] flex items-center justify-center shrink-0">
            <Megaphone size={22} />
          </div>
          <div className="min-w-0">
            {statsLoading ? (
              <Skeleton className="h-8 w-16 mb-1" />
            ) : (
              <p className="text-2xl font-black text-foreground">
                {stats?.enabledAnnouncements ?? 0}
                <span className="text-xs font-semibold text-muted-foreground ml-1.5">
                  + {stats?.activeFlashMessages ?? 0} flash
                </span>
              </p>
            )}
            <p className="text-xs font-semibold text-muted-foreground">Active Screen Broadcasts</p>
          </div>
        </div>

        <div className="sanctuary-card rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Calendar size={22} />
          </div>
          <div className="min-w-0">
            {statsLoading ? (
              <Skeleton className="h-8 w-16 mb-1" />
            ) : (
              <p className="text-2xl font-black text-foreground">
                {stats?.upcomingEvents ?? 0}
                <span className="text-xs font-semibold text-muted-foreground ml-1.5">
                  · {stats?.scheduledYears ?? 0} yrs
                </span>
              </p>
            )}
            <p className="text-xs font-semibold text-muted-foreground">
              Upcoming Events & Schedules
            </p>
          </div>
        </div>
      </div>

      {/* Main Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Managed Sanctuaries Quick Control */}
        <section className="lg:col-span-7 sanctuary-card rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 size={16} className="text-primary" />
              <h2 className="text-sm font-bold text-foreground">Managed Mosques</h2>
            </div>
            <Link
              href="/dashboard/mosques"
              className="text-xs font-bold text-primary hover:underline"
            >
              Manage all →
            </Link>
          </div>

          <div className="divide-y divide-border flex-1">
            {mosquesLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="px-5 py-4 flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-xl" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <Skeleton className="h-7 w-20 rounded-full" />
                </div>
              ))
            ) : !mosquesData?.length ? (
              <div className="py-12 px-5 text-center space-y-3">
                <p className="text-sm font-semibold text-foreground">No mosques registered yet</p>
                <p className="text-xs text-muted-foreground">
                  Create your first mosque to generate prayer timetables and launch live TV displays.
                </p>
                <Link href="/dashboard/mosques/new" className={cn(buttonVariants({ size: "sm" }))}>
                  <Plus size={14} /> Add First Mosque
                </Link>
              </div>
            ) : (
              mosquesData.slice(0, 6).map((m) => {
                const isOnline = m.status === "ONLINE";
                const toggling =
                  toggleStatusMutation.isPending && toggleStatusMutation.variables?.id === m.id;
                return (
                  <div
                    key={m.id}
                    className="px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-center gap-3 hover:bg-muted/40 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Building2 size={17} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/dashboard/mosques/${m.id}`}
                        className="text-sm font-bold text-foreground hover:text-primary transition-colors truncate block"
                      >
                        {m.name}
                      </Link>
                      <p className="text-xs text-muted-foreground truncate">
                        {m.city}, {m.countryCode}
                        {m.timezone ? ` · ${m.timezone}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={toggling}
                        onClick={() =>
                          toggleStatusMutation.mutate({
                            id: m.id,
                            nextStatus: isOnline ? "OFFLINE" : "ONLINE",
                          })
                        }
                        title={isOnline ? "Click to take Offline" : "Click to publish Online"}
                        className={cn(
                          "inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border transition-all cursor-pointer disabled:opacity-50",
                          isOnline
                            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/20"
                            : "bg-muted text-muted-foreground border-border hover:text-foreground"
                        )}
                      >
                        <Power size={11} />
                        {isOnline ? "Online" : "Offline"}
                      </button>

                      <a
                        href={`/mosques/${m.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Launch 16:9 Live TV Kiosk"
                        className="p-1.5 rounded-lg border border-border bg-surface text-muted-foreground hover:text-primary hover:border-primary/30 transition-colors"
                      >
                        <Tv size={14} />
                      </a>
                      <a
                        href={`/mosques/${m.slug}/mobile`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open Mobile Companion"
                        className="p-1.5 rounded-lg border border-border bg-surface text-muted-foreground hover:text-primary hover:border-primary/30 transition-colors"
                      >
                        <Smartphone size={14} />
                      </a>
                      <Link
                        href={`/dashboard/mosques/${m.id}/prayer-times`}
                        title="Prayer Timetable"
                        className="p-1.5 rounded-lg border border-border bg-surface text-muted-foreground hover:text-primary hover:border-primary/30 transition-colors"
                      >
                        <AlarmClock size={14} />
                      </Link>
                      <Link
                        href={`/dashboard/mosques/${m.id}`}
                        className="text-xs font-bold text-primary hover:underline pl-1"
                      >
                        Hub →
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Recent Audit & Activity Feed */}
        <section className="lg:col-span-5 sanctuary-card rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity size={16} className="text-[var(--islamic-gold)]" />
              <h2 className="text-sm font-bold text-foreground">Recent Activity</h2>
            </div>
            <Link
              href="/dashboard/activity"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              Full Log <ArrowUpRight size={12} />
            </Link>
          </div>

          <div className="divide-y divide-border flex-1">
            {statsLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="px-5 py-3.5 space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-52" />
                </div>
              ))
            ) : !stats?.recentAuditLogs?.length ? (
              <div className="py-12 px-5 text-center text-xs text-muted-foreground">
                No audited admin actions recorded yet. Updates to mosques, timetables, broadcasts,
                and staff will appear here in real time.
              </div>
            ) : (
              stats.recentAuditLogs.slice(0, 7).map((entry) => (
                <div key={entry.id} className="px-5 py-3 hover:bg-muted/30 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border",
                        actionBadgeTone(entry.action)
                      )}
                    >
                      {entry.action}
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {formatShortTime(entry.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-foreground font-medium truncate">
                      {entry.actor?.email ?? "System"}
                    </span>
                    <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                      {entry.entity}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
      {/* Sanctuary Health & Platform Analytics Overview (FR-11.1) */}
      {analytics && (
        <section className="sanctuary-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 size={17} className="text-primary" />
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Sanctuary Health &amp; Platform Analytics
                </h2>
                <p className="text-xs text-muted-foreground">
                  Live timetable readiness, worshipper bookmarks, 2FA posture &amp; API runtime
                  telemetry.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1">
                <Cpu size={12} className="text-primary" />
                Uptime {Math.floor(analytics.system.uptimeSec / 60)}m ·{" "}
                {analytics.system.heapUsedMb} MB
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1">
                <Heart size={12} className="text-[var(--islamic-gold)]" />
                {analytics.engagement.totalFavorites} Saved Bookmarks
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Progress Meters */}
            <div className="lg:col-span-5 space-y-3.5">
              {[
                {
                  label: "Public Directory Online Ratio",
                  pct:
                    analytics.mosques.total > 0
                      ? Math.round((analytics.mosques.online / analytics.mosques.total) * 100)
                      : 0,
                  detail: `${analytics.mosques.online}/${analytics.mosques.total} mosques online`,
                  bar: "bg-emerald-500",
                },
                {
                  label: "365-Day Prayer Timetable Coverage",
                  pct: analytics.mosques.scheduledCoveragePct,
                  detail: `${analytics.mosques.scheduledCoveragePct}% have active schedules`,
                  bar: "bg-primary",
                },
                ...(analytics.users
                  ? [
                      {
                        label: "Administrator 2FA TOTP Adoption",
                        pct: analytics.users.twoFactorPct,
                        detail: `${analytics.users.twoFactorEnabled}/${analytics.users.total} accounts (${analytics.users.activeSessions} active devices)`,
                        bar: "bg-amber-500",
                      },
                    ]
                  : []),
              ].map((meter) => (
                <div key={meter.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">{meter.label}</span>
                    <span className="font-mono font-bold text-muted-foreground">{meter.pct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn("h-full rounded-full transition-all duration-500", meter.bar)}
                      style={{ width: `${Math.min(100, Math.max(4, meter.pct))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">{meter.detail}</p>
                </div>
              ))}
            </div>

            {/* Popular Sanctuaries Leaderboard */}
            <div className="lg:col-span-7 rounded-2xl border border-border bg-surface/60 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <span>Most Active Public Sanctuaries</span>
                {analytics.users && (
                  <Link href="/dashboard/users" className="text-primary hover:underline flex items-center gap-1">
                    <ShieldCheck size={12} /> {analytics.users.total} Users →
                  </Link>
                )}
              </div>
              {analytics.popularMosques.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No online mosques yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {analytics.popularMosques.map((pm, idx) => (
                    <div
                      key={pm.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-primary/12 text-primary font-black text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <Link
                          href={`/dashboard/mosques/${pm.id}`}
                          className="font-bold text-foreground hover:text-primary truncate"
                        >
                          {pm.name}
                        </Link>
                        <span className="hidden sm:inline text-muted-foreground shrink-0">
                          {pm.city}, {pm.countryCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground shrink-0 font-mono">
                        <span>{pm.favorites}★</span>
                        <span>·</span>
                        <span>{pm.announcements} notices</span>
                        <span>·</span>
                        <span>{pm.events} events</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
