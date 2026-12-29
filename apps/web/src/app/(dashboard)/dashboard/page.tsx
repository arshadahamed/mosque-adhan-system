"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { AlarmClock, Megaphone, Plus, Power, Smartphone, Tv } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { PageTitle } from "@/components/ui/page-title";
import { ApprovalBadge, WaitingMosques } from "@/components/mosque/approval";
import { isApproved, type Approval } from "@/lib/approval";
import { auditLabel } from "@/lib/audit-labels";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
import { cn } from "@/lib/utils";

interface DashboardMosque {
  id: string;
  slug: string;
  name: string;
  city: string;
  countryCode: string;
  status: "ONLINE" | "OFFLINE";
  timezone?: string;
  approval?: Approval;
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
  timetableGaps?: { mosqueId: string; name: string; year: number }[];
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
  } | null;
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
  // Someone who has only signed up may not read the numbers yet.
  const looksAfterMosques = !!accessToken && user?.role !== "PUBLIC";

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["dashboard-overview-stats"],
    queryFn: async () => {
      const res = await api.get("/mosques/stats/overview");
      return res.data.data as OverviewStats;
    },
    enabled: looksAfterMosques,
    refetchInterval: 20_000,
  });

  const { data: mosquesData, isLoading: mosquesLoading } = useQuery({
    queryKey: ["dashboard-mosques"],
    queryFn: async () => {
      const res = await api.get("/mosques?mine=true&limit=50");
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
    enabled: looksAfterMosques,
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

  const nothingYet = mosquesData?.length === 0;
  const greetingName = user?.email?.split("@")[0];
  const facts: { icon: Lottie3DIconName; value: number; of?: string; label: string; href?: string }[] = [
    { icon: "mosque", value: online, of: `of ${total}`, label: "Mosques online", href: "/dashboard/mosques" },
    { icon: "display", value: stats?.connectedScreens ?? 0, label: "Screens connected now" },
    {
      icon: "megaphone",
      value: stats?.enabledAnnouncements ?? 0,
      of: stats?.activeFlashMessages ? `and ${stats.activeFlashMessages} on the ticker` : undefined,
      label: "Announcements showing",
    },
    { icon: "calendar", value: stats?.upcomingEvents ?? 0, label: "Upcoming events" },
  ];

  return (
    <div className="space-y-8">
      {platformSettings?.bannerText && (
        <div className="flex items-center gap-3 rounded-xl bg-accent/15 px-4 py-3 text-[15px] font-medium text-foreground">
          <Megaphone size={18} className="shrink-0 text-[var(--gold-ink)]" />
          <span>{platformSettings.bannerText}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-5">
        <PageTitle
          icon="crescent"
          title={greetingName ? `Assalamu alaikum, ${greetingName}` : "Assalamu alaikum"}
          description={today}
        />
        <Link href="/dashboard/mosques/new" className={cn(buttonVariants(), "h-11 sm:hidden")}>
          <Plus size={18} /> Add mosque
        </Link>
      </div>

      <WaitingMosques />

      {!!stats?.timetableGaps?.length && (
        <section aria-label="Missing timetables" className="rounded-2xl border border-[var(--gold-ink)]/40 bg-accent/12 p-5">
          <h2 className="flex items-center gap-2.5 text-base font-semibold text-foreground">
            <AlarmClock size={19} className="shrink-0 text-[var(--gold-ink)]" aria-hidden="true" />
            Missing timetables
          </h2>
          <ul className="mt-1 divide-y divide-border">
            {stats.timetableGaps.map((gap) => (
              <li key={gap.mosqueId} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
                <span className="text-[15px] text-foreground">
                  {gap.name} <span className="text-muted-foreground">has no times for {gap.year}</span>
                </span>
                <Link
                  href={`/dashboard/mosques/${gap.mosqueId}/prayer-times`}
                  className="inline-flex min-h-11 items-center text-[15px] font-medium text-primary hover:underline"
                >
                  Set up {gap.year}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!nothingYet && (
        <dl className="sanctuary-card grid grid-cols-1 divide-y divide-border rounded-2xl sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
          {facts.map((f) => (
            <div key={f.label} className="group relative flex items-center gap-4 p-5">
              <Lottie3DIcon name={f.icon} size={52} play="hover" />
              <div className="flex min-w-0 flex-col-reverse">
                <dt className="text-[15px] text-muted-foreground">
                  {f.href ? (
                    <Link href={f.href} className="after:absolute after:inset-0 hover:text-primary">{f.label}</Link>
                  ) : (
                    f.label
                  )}
                </dt>
                <dd className="flex flex-wrap items-baseline gap-x-2 text-3xl font-semibold leading-tight text-foreground">
                  {statsLoading && mosquesLoading ? <Skeleton className="h-9 w-14" /> : f.value}
                  {f.of && <span className="text-sm font-normal text-muted-foreground">{f.of}</span>}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <section className={cn("sanctuary-card overflow-hidden rounded-2xl", nothingYet ? "xl:col-span-12" : "xl:col-span-8")}>
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
            <h2 className="text-lg font-semibold text-foreground">Your mosques</h2>
            <Link href="/dashboard/mosques" className="text-sm font-medium text-primary hover:underline">
              See all
            </Link>
          </div>

          <div className="divide-y divide-border">
            {mosquesLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-5 py-4">
                  <Skeleton className="h-11 w-11 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-44" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                  <Skeleton className="h-9 w-24 rounded-full" />
                </div>
              ))
            ) : !mosquesData?.length ? (
              <div className="flex flex-col items-center gap-3 px-5 py-14 text-center">
                <Lottie3DIcon name="mosque" size={84} />
                <p className="text-lg font-semibold text-foreground">Add your first mosque</p>
                <p className="max-w-[46ch] text-[15px] text-muted-foreground">
                  Enter its name and address, then set up the prayer times. The public sees it once a site
                  administrator has approved it.
                </p>
                <Link href="/dashboard/mosques/new" className={cn(buttonVariants(), "mt-1 h-11")}>
                  <Plus size={18} /> Add mosque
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
                    className="group flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-nowrap"
                  >
                    <Lottie3DIcon name="mosque" size={44} play="hover" />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/dashboard/mosques/${m.id}`}
                        className="block truncate text-base font-semibold text-foreground transition-colors hover:text-primary"
                      >
                        {m.name}
                      </Link>
                      <p className="truncate text-sm text-muted-foreground">
                        {m.city}, {m.countryCode}
                      </p>
                    </div>

                    <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                      {!isApproved(m) ? (
                        <ApprovalBadge approval={m.approval} className="mr-auto h-9 sm:mr-1" />
                      ) : (
                        <button
                          type="button"
                          disabled={toggling}
                          onClick={() =>
                            toggleStatusMutation.mutate({
                              id: m.id,
                              nextStatus: isOnline ? "OFFLINE" : "ONLINE",
                            })
                          }
                          title={isOnline ? "Take offline" : "Put online"}
                          className={cn(
                            "mr-auto inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors disabled:opacity-50 sm:mr-1 sm:h-9",
                            isOnline
                              ? "bg-primary/12 text-primary hover:bg-primary/20"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Power size={14} />
                          {isOnline ? "Online" : "Offline"}
                        </button>
                      )}
                      {[
                        { label: "Open TV display", href: `/mosques/${m.slug}`, icon: Tv, external: true },
                        { label: "Open mobile page", href: `/mosques/${m.slug}/mobile`, icon: Smartphone, external: true },
                        { label: "Prayer timetable", href: `/dashboard/mosques/${m.id}/prayer-times`, icon: AlarmClock, external: false },
                      ].filter((link) => !link.external || isApproved(m)).map(({ label, href, icon: Icon, external }) => (
                        <Link
                          key={label}
                          href={href}
                          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                          title={label}
                          aria-label={`${label}, ${m.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/12 hover:text-primary sm:h-9 sm:w-9"
                        >
                          <Icon size={18} />
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {!nothingYet && (
          <section className="xl:col-span-4">
            <div className="flex items-center justify-between gap-3 pb-2 pt-1">
              <h2 className="text-lg font-semibold text-foreground">Recent activity</h2>
              <Link href="/dashboard/activity" className="text-sm font-medium text-primary hover:underline">
                See all
              </Link>
            </div>
            {statsLoading ? (
              <div className="space-y-4 py-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : !stats?.recentAuditLogs?.length ? (
              <p className="py-4 text-[15px] text-muted-foreground">
                Changes to mosques, timetables and announcements will show here.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {stats.recentAuditLogs.slice(0, 6).map((entry) => (
                  <li key={entry.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-medium text-foreground">{auditLabel(entry.action)}</span>
                      <span className="shrink-0 text-[13px] text-muted-foreground">{formatShortTime(entry.createdAt)}</span>
                    </div>
                    <p className="truncate text-sm text-muted-foreground">{entry.actor?.email ?? "System"}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {analytics && (
        <section className="space-y-5 border-t border-border pt-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-foreground">Platform health</h2>
            {analytics.system && (
              <p className="text-sm text-muted-foreground">
                Server up {Math.floor(analytics.system.uptimeSec / 60)} min, using {analytics.system.heapUsedMb} MB
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="space-y-5">
              {[
                {
                  label: "Mosques online",
                  pct:
                    analytics.mosques.total > 0
                      ? Math.round((analytics.mosques.online / analytics.mosques.total) * 100)
                      : 0,
                  detail: `${analytics.mosques.online} of ${analytics.mosques.total}`,
                },
                {
                  label: "Mosques with a timetable",
                  pct: analytics.mosques.scheduledCoveragePct,
                  detail: `${analytics.mosques.scheduledCoveragePct}%`,
                },
                ...(analytics.users
                  ? [
                      {
                        label: "Accounts with two-step sign-in",
                        pct: analytics.users.twoFactorPct,
                        detail: `${analytics.users.twoFactorEnabled} of ${analytics.users.total}`,
                      },
                    ]
                  : []),
              ].map((meter) => (
                <div key={meter.label}>
                  <div className="flex items-baseline justify-between gap-3 text-[15px]">
                    <span className="text-foreground">{meter.label}</span>
                    <span className="font-semibold text-foreground">{meter.detail}</span>
                  </div>
                  <div
                    role="meter"
                    aria-label={meter.label}
                    aria-valuenow={meter.pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, Math.max(0, meter.pct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div>
              <h3 className="pb-1 text-[15px] font-semibold text-foreground">Most followed mosques</h3>
              {analytics.popularMosques.length === 0 ? (
                <p className="text-[15px] text-muted-foreground">No mosques are online yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {analytics.popularMosques.map((pm) => (
                    <li key={pm.id} className="flex items-baseline justify-between gap-3 py-2.5">
                      <Link
                        href={`/dashboard/mosques/${pm.id}`}
                        className="truncate text-[15px] font-medium text-foreground hover:text-primary"
                      >
                        {pm.name}
                      </Link>
                      <span className="shrink-0 text-sm text-muted-foreground">
                        {pm.favorites} {pm.favorites === 1 ? "follower" : "followers"}, {pm.announcements}{" "}
                        {pm.announcements === 1 ? "notice" : "notices"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
