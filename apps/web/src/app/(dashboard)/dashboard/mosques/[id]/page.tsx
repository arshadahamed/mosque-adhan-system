"use client";

import { use, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  Activity,
  AlarmClock,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Code2,
  Image as ImageIcon,
  Megaphone,
  Monitor,
  Pencil,
  Power,
  RefreshCw,
  Settings,
  Smartphone,
  Sparkles,
  Tv,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { applyAdhanOffset, computeIqamah, type RawIqamahValue } from "@/lib/display-utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

interface MosqueDetail {
  id: string;
  slug: string;
  name: string;
  status: "ONLINE" | "OFFLINE";
  address?: string;
  zipcode?: string;
  city?: string;
  countryCode?: string;
  timezone?: string;
  email?: string;
  phone?: string;
  capacityMen?: number;
  capacityWomen?: number;
}

interface WidgetSummary {
  mosque?: {
    config?: {
      offsets?: Record<string, number | undefined>;
      iqama?: Record<string, RawIqamahValue> & { enabled?: boolean };
      jumua?: { times?: string[]; time1?: string; time2?: string; time3?: string };
    };
  };
  today: {
    fajr: string;
    shuruq: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  } | null;
}

interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
  actor?: { email: string } | null;
}

const HUB_MODULES = [
  {
    icon: Tv,
    label: "Live Display Studio",
    desc: "Live 16:9 TV preview, instant urgent broadcast banners, theme presets & force refresh",
    href: "display",
    accent: "bg-amber-500/15 text-[var(--islamic-gold)]",
  },
  {
    icon: AlarmClock,
    label: "Prayer Timetable",
    desc: "1-click astronomical 365-day generator, CSV import/export, ±minute shifter & day CRUD",
    href: "prayer-times",
    accent: "bg-primary/12 text-primary",
  },
  {
    icon: Settings,
    label: "Adhan & Iqamah Config",
    desc: "Configure Iqamah delays/fixed times, Jumu’ah, Hijri offset, silence & display screens",
    href: "config",
    accent: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  },
  {
    icon: Megaphone,
    label: "Media Broadcasts & Flash",
    desc: "Upload Photo & Video notices with linear interval gaps, clear details & scrolling ticker",
    href: "announcements",
    accent: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  },
  {
    icon: Calendar,
    label: "Community Events",
    desc: "Schedule classes, Khutbahs, Taraweeh & Iftar gatherings with categories",
    href: "events",
    accent: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
  },
  {
    icon: Users,
    label: "Staff & RBAC Access",
    desc: "Invite mosque admins & staff by email, switch roles, and revoke dashboard access",
    href: "staff",
    accent: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  },
  {
    icon: ImageIcon,
    label: "Gallery & QR Poster Kit",
    desc: "Curate mosque photos, 1-click set TV wallpaper or logo, and download printable QR posters",
    href: "gallery",
    accent: "bg-teal-500/12 text-teal-600 dark:text-teal-400",
  },
  {
    icon: Pencil,
    label: "Sanctuary Details",
    desc: "Edit mosque profile, coordinates, timezone, capacities, facilities & donation link",
    href: "edit",
    accent: "bg-muted text-foreground",
  },
];

const PRAYER_SLOTS = [
  { key: "fajr", label: "Fajr" },
  { key: "shuruq", label: "Shuruq" },
  { key: "dhuhr", label: "Dhuhr" },
  { key: "asr", label: "Asr" },
  { key: "maghrib", label: "Maghrib" },
  { key: "isha", label: "Isha" },
] as const;

export default function MosqueHubPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const [pushNotice, setPushNotice] = useState("");

  const { data: mosque } = useQuery({
    queryKey: ["mosque", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}`);
      return res.data.data as MosqueDetail;
    },
    enabled: !!accessToken,
  });

  const { data: widget } = useQuery({
    queryKey: ["mosque-widget-hub", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/widget`);
      return res.data.data as WidgetSummary;
    },
    enabled: !!accessToken,
  });

  const { data: streamStatus } = useQuery({
    queryKey: ["mosque-stream-status", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/stream-status`);
      return res.data.data as { connectedScreens: number };
    },
    enabled: !!accessToken,
    refetchInterval: 15_000,
  });

  const { data: recentAudit } = useQuery({
    queryKey: ["mosque-audit-mini", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/audit-logs?limit=5`);
      return res.data.data as AuditEntry[];
    },
    enabled: !!accessToken,
  });

  const statusMutation = useMutation({
    mutationFn: async (nextStatus: "ONLINE" | "OFFLINE") => {
      await api.patch(`/mosques/${id}`, { status: nextStatus });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mosque", id] });
      queryClient.invalidateQueries({ queryKey: ["mosque-sidebar", id] });
      queryClient.invalidateQueries({ queryKey: ["admin-mosques"] });
    },
  });

  const refreshTvMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/mosques/${id}/broadcast`, { type: "refresh" });
      return res.data.data as { deliveredTo: number };
    },
    onSuccess: (d) => {
      setPushNotice(
        d.deliveredTo > 0
          ? `Refreshed ${d.deliveredTo} live TV screen${d.deliveredTo === 1 ? "" : "s"}`
          : "Refresh signal sent (0 screens currently connected)"
      );
      setTimeout(() => setPushNotice(""), 4000);
    },
  });

  const isOnline = mosque?.status === "ONLINE";
  const connectedScreens = streamStatus?.connectedScreens ?? 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="sanctuary-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-5">
        <div className="space-y-2 min-w-0">
          <Link
            href="/dashboard/mosques"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Mosques
          </Link>
          <div className="flex items-center gap-4">
            <Lottie3DIcon name="mosque" size={58} />
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground truncate">
                {mosque?.name ?? "Loading sanctuary…"}
              </h1>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground mt-1">
                <span className="font-mono">ID {mosque?.id?.slice(-8)}</span>
                {mosque?.timezone && (
                  <>
                    <span>·</span>
                    <span className="font-mono">{mosque.timezone}</span>
                  </>
                )}
                <span>·</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                  <Tv size={12} className="text-primary" />
                  {connectedScreens} TV{connectedScreens === 1 ? "" : "s"} live
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!mosque || statusMutation.isPending}
            onClick={() => statusMutation.mutate(isOnline ? "OFFLINE" : "ONLINE")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:opacity-50",
              isOnline
                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                : "bg-surface text-muted-foreground border-border hover:text-foreground"
            )}
          >
            <Power size={13} />
            {isOnline ? "Status: Online" : "Status: Offline"}
          </button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={refreshTvMutation.isPending}
            onClick={() => refreshTvMutation.mutate()}
            className="gap-1.5"
          >
            <RefreshCw size={13} className={cn(refreshTvMutation.isPending && "animate-spin")} />
            Sync TVs
          </Button>

          {mosque?.slug && (
            <>
              <a
                href={`/mosques/${mosque.slug}/eid`}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
              >
                <Sparkles size={13} className="text-[var(--islamic-gold)]" />
                Eid Screen
              </a>
              <a
                href={`/mosques/${mosque.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
              >
                Open Live TV <ArrowUpRight size={14} />
              </a>
            </>
          )}
        </div>
      </div>

      {pushNotice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          {pushNotice}
        </div>
      )}

      {/* Today's Live Adhan & Iqamah Matrix */}
      <div className="sanctuary-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Today&apos;s Live Adhan &amp; Iqamah Schedule
            </h2>
            <p className="text-xs text-muted-foreground">
              Computed live from your active timetable and Iqamah configuration.
            </p>
          </div>
          {(() => {
            const jCfg = widget?.mosque?.config?.jumua;
            const jList = [
              ...(jCfg?.times ?? []),
              jCfg?.time1,
              jCfg?.time2,
              jCfg?.time3,
            ].filter((v, idx, arr): v is string => Boolean(v?.trim()) && arr.indexOf(v) === idx);
            if (!jList.length) return null;
            return (
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/15 text-[var(--islamic-gold)] border border-amber-500/30">
                Jumu&apos;ah: {jList.join(" · ")}
              </span>
            );
          })()}
        </div>

        {widget?.today ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {PRAYER_SLOTS.map(({ key, label }) => {
              const offsets = widget.mosque?.config?.offsets ?? {};
              const iqMap = widget.mosque?.config?.iqama ?? {};
              const iqEnabled = iqMap.enabled !== false;
              const adhan = applyAdhanOffset(widget.today![key], offsets[key]);
              const iqRule = key !== "shuruq" ? iqMap[key] : undefined;
              const iqTime = key !== "shuruq" && iqEnabled ? computeIqamah(adhan, iqRule) : null;
              return (
                <div
                  key={key}
                  className="rounded-xl border border-border bg-surface/70 p-3 text-center"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {label}
                  </p>
                  <p className="text-xl font-black font-mono text-foreground mt-1 tabular-nums">
                    {adhan}
                  </p>
                  <p className="text-[11px] font-semibold text-[var(--islamic-gold)] mt-1 tabular-nums">
                    {iqTime ? `Iqamah ${iqTime}` : key === "shuruq" ? "Sunrise" : "—"}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-foreground">
              <AlertTriangle size={18} className="text-[var(--islamic-gold)] shrink-0" />
              <span>
                No prayer timetable found for today. Generate an entire 365-day astronomical
                schedule in one click.
              </span>
            </div>
            <Link
              href={`/dashboard/mosques/${id}/prayer-times`}
              className={cn(buttonVariants({ size: "sm" }))}
            >
              Generate Timetable →
            </Link>
          </div>
        )}
      </div>

      {/* 8 Operational Module Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {HUB_MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.href}
              href={`/dashboard/mosques/${id}/${mod.href}`}
              className="sanctuary-card rounded-2xl p-5 group flex flex-col gap-3 hover:-translate-y-0.5"
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                    mod.accent
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                  {mod.label}
                </h3>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{mod.desc}</p>
              <div className="mt-auto text-xs font-bold text-primary">Open →</div>
            </Link>
          );
        })}
      </div>

      {/* Bottom Info & Recent Mosque Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {mosque && (
          <div className="lg:col-span-7 sanctuary-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-[11px] text-[var(--islamic-gold)] uppercase font-bold tracking-wider mb-0.5">
                Address
              </p>
              <p className="text-foreground">
                {mosque.address}, {mosque.zipcode} {mosque.city?.toUpperCase()} {mosque.countryCode}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[var(--islamic-gold)] uppercase font-bold tracking-wider mb-0.5">
                Contact
              </p>
              <p className="text-foreground truncate">{mosque.email || "No email set"}</p>
              {mosque.phone && <p className="text-xs text-muted-foreground">{mosque.phone}</p>}
            </div>
            <div>
              <p className="text-[11px] text-[var(--islamic-gold)] uppercase font-bold tracking-wider mb-0.5">
                Hall Capacities
              </p>
              <p className="text-foreground">
                Men: <strong>{mosque.capacityMen ?? 0}</strong> · Women:{" "}
                <strong>{mosque.capacityWomen ?? 0}</strong>
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-[11px] text-[var(--islamic-gold)] uppercase font-bold tracking-wider mb-1.5">
                Public Kiosk, Mobile &amp; Embed Surfaces
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "16:9 Modern TV", href: `/mosques/${mosque.slug}`, icon: Tv },
                  { label: "16:9 Classic TV", href: `/mosques/${mosque.slug}/classic`, icon: Monitor },
                  { label: "9:16 Portrait Totem", href: `/mosques/${mosque.slug}/portrait`, icon: Smartphone },
                  { label: "Eid Special TV", href: `/mosques/${mosque.slug}/eid`, icon: Sparkles },
                  { label: "Mobile Portal", href: `/mosques/${mosque.slug}/mobile`, icon: Smartphone },
                  { label: "Messages Board", href: `/mosques/${mosque.slug}/messages`, icon: Megaphone },
                  { label: "Website Embed", href: `/mosques/${mosque.slug}/embed`, icon: Code2 },
                ].map((surface) => {
                  const SIcon = surface.icon;
                  return (
                    <a
                      key={surface.href}
                      href={surface.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-surface hover:border-primary/40 hover:text-primary text-xs font-semibold text-foreground transition-colors"
                    >
                      <SIcon size={12} className="text-primary" />
                      {surface.label}
                      <ArrowUpRight size={11} className="text-muted-foreground" />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="lg:col-span-5 sanctuary-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Activity size={15} className="text-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                Recent Sanctuary Audit
              </h3>
            </div>
            <Link href="/dashboard/activity" className="text-xs font-bold text-primary hover:underline">
              All →
            </Link>
          </div>
          {!recentAudit?.length ? (
            <p className="text-xs text-muted-foreground">No recent audit logs for this mosque.</p>
          ) : (
            <div className="space-y-2.5">
              {recentAudit.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-foreground">{a.action}</span>
                    <span className="text-muted-foreground"> · {a.actor?.email ?? "System"}</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                    {new Date(a.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
