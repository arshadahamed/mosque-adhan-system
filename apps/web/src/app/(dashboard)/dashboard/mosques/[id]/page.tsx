"use client";

import { use, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowUpRight,
  Code2,
  Megaphone,
  Monitor,
  Power,
  RefreshCw,
  Smartphone,
  Sparkles,
  Tv,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { applyAdhanOffset, computeIqamah, type RawIqamahValue } from "@/lib/display-utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { PageTitle } from "@/components/ui/page-title";
import { TimetableNotices } from "@/components/mosque/timetable-notices";
import { isApproved, type Approval } from "@/components/mosque/approval";
import { dayKey, effectiveIqama } from "@/lib/schedule-utils";
import { auditLabel } from "@/lib/audit-labels";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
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
  approval?: Approval;
}

interface WidgetSummary {
  mosque?: {
    config?: {
      offsets?: Record<string, number | undefined>;
      iqama?: Record<string, RawIqamahValue> & { enabled?: boolean };
      regional?: { hijriAdjust?: number };
      jumua?: { times?: string[]; time1?: string; time2?: string; time3?: string };
    };
  };
  today: {
    year: number;
    month: number;
    day: number;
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

const HUB_MODULES: { icon: Lottie3DIconName; label: string; desc: string; href: string }[] = [
  { icon: "display", label: "Live display", desc: "Preview screens and send an instant message", href: "display" },
  { icon: "alarm", label: "Prayer timetable", desc: "Generate or import a full year", href: "prayer-times" },
  { icon: "clock", label: "Adhan and iqamah", desc: "Iqamah times, Jumu'ah and screen settings", href: "config" },
  { icon: "hourglass", label: "Planned changes", desc: "Future iqamah times and Friday speakers", href: "schedule" },
  { icon: "megaphone", label: "Announcements", desc: "Photos, videos and ticker messages", href: "announcements" },
  { icon: "calendar", label: "Events", desc: "Classes, talks and iftars", href: "events" },
  { icon: "users", label: "Staff", desc: "Who can help run this mosque", href: "staff" },
  { icon: "gallery", label: "Gallery and QR", desc: "Photos, backgrounds and printable signs", href: "gallery" },
  { icon: "edit", label: "Mosque details", desc: "Address, capacity and facilities", href: "edit" },
];

const PRAYER_SLOTS = [
  { key: "fajr", label: "Fajr" },
  { key: "shuruq", label: "Sunrise" },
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
  const approved = isApproved(mosque);
  const connectedScreens = streamStatus?.connectedScreens ?? 0;

  const jumua = widget?.mosque?.config?.jumua;
  const jumuaTimes = [...(jumua?.times ?? []), jumua?.time1, jumua?.time2, jumua?.time3].filter(
    (v, idx, arr): v is string => Boolean(v?.trim()) && arr.indexOf(v) === idx
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <PageTitle
          icon="mosque"
          title={mosque?.name ?? "Loading…"}
          description={
            mosque
              ? `${mosque.city}, ${mosque.countryCode}. ${
                  connectedScreens === 0
                    ? "No screens connected"
                    : `${connectedScreens} screen${connectedScreens === 1 ? "" : "s"} connected`
                }.`
              : undefined
          }
          back={{ href: "/dashboard/mosques", label: "All mosques" }}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {approved && (
            <>
              <button
                type="button"
                disabled={!mosque || statusMutation.isPending}
                onClick={() => statusMutation.mutate(isOnline ? "OFFLINE" : "ONLINE")}
                title={isOnline ? "Take offline" : "Put online"}
                className={cn(
                  "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors disabled:opacity-50",
                  isOnline
                    ? "bg-primary/12 text-primary hover:bg-primary/20"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <Power size={15} />
                {isOnline ? "Online" : "Offline"}
              </button>
              <Button
                type="button"
                variant="outline"
                disabled={refreshTvMutation.isPending}
                onClick={() => refreshTvMutation.mutate()}
                className="h-11"
              >
                <RefreshCw size={16} className={cn(refreshTvMutation.isPending && "animate-spin")} />
                Refresh screens
              </Button>
              {mosque?.slug && (
                <a
                  href={`/mosques/${mosque.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonVariants(), "h-11")}
                >
                  Open display <ArrowUpRight size={16} />
                </a>
              )}
            </>
          )}
        </div>
      </div>

      {pushNotice && (
        <div role="status" className="rounded-xl bg-primary/12 px-4 py-3 text-[15px] font-medium text-primary">
          {pushNotice}
        </div>
      )}

      <TimetableNotices mosqueId={id} linkToTimetable />

      <section aria-label="Today's prayer times" className="admin-rail geometric-pattern-dark overflow-hidden rounded-2xl text-foreground">
        {widget?.today ? (
          <>
            <dl className="grid grid-cols-2 gap-y-5 p-6 sm:grid-cols-3 lg:grid-cols-6">
              {PRAYER_SLOTS.map(({ key, label }) => {
                const offsets = widget.mosque?.config?.offsets ?? {};
                const iqMap = effectiveIqama(
                  widget.mosque?.config?.iqama,
                  dayKey(widget.today!),
                  Number(widget.mosque?.config?.regional?.hijriAdjust) || 0
                );
                const iqEnabled = iqMap.enabled !== false;
                const adhan = applyAdhanOffset(widget.today![key], offsets[key]);
                const iqRule = key !== "shuruq" ? iqMap[key] : undefined;
                const iqTime = key !== "shuruq" && iqEnabled ? computeIqamah(adhan, iqRule) : null;
                return (
                  <div key={key}>
                    <dt className="text-[15px] text-muted-foreground">{label}</dt>
                    <dd className="text-3xl font-semibold leading-tight">{adhan}</dd>
                    {iqTime && <dd className="text-sm text-primary">Iqamah {iqTime}</dd>}
                  </div>
                );
              })}
            </dl>
            {jumuaTimes.length > 0 && (
              <p className="border-t border-border px-6 py-3 text-[15px]">
                <span className="text-muted-foreground">Jumu&apos;ah</span>{" "}
                <span className="font-semibold">{jumuaTimes.join(", ")}</span>
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div className="flex items-center gap-4">
              <Lottie3DIcon name="alarm" size={56} />
              <div>
                <p className="text-lg font-semibold">No timetable for today</p>
                <p className="text-[15px] text-muted-foreground">Generate a full year from the mosque&apos;s location.</p>
              </div>
            </div>
            <Link href={`/dashboard/mosques/${id}/prayer-times`} className={cn(buttonVariants(), "h-11")}>
              Generate timetable
            </Link>
          </div>
        )}
      </section>

      <nav aria-label="Mosque settings" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {HUB_MODULES.map((mod) => (
          <Link
            key={mod.href}
            href={`/dashboard/mosques/${id}/${mod.href}`}
            className="sanctuary-card group flex items-center gap-4 rounded-2xl p-5"
          >
            <Lottie3DIcon name={mod.icon} size={56} play="hover" />
            <span className="min-w-0">
              <span className="block text-base font-semibold text-foreground transition-colors group-hover:text-primary">
                {mod.label}
              </span>
              <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{mod.desc}</span>
            </span>
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {mosque && approved && (
          <section className="lg:col-span-7">
            <h2 className="pb-2 text-lg font-semibold text-foreground">Screens and pages</h2>
            <ul className="divide-y divide-border border-y border-border">
              {[
                { label: "Main TV display", href: `/mosques/${mosque.slug}`, icon: Tv },
                { label: "Classic timetable display", href: `/mosques/${mosque.slug}/classic`, icon: Monitor },
                { label: "Portrait display", href: `/mosques/${mosque.slug}/portrait`, icon: Smartphone },
                { label: "Eid display", href: `/mosques/${mosque.slug}/eid`, icon: Sparkles },
                { label: "Mobile page", href: `/mosques/${mosque.slug}/mobile`, icon: Smartphone },
                { label: "Messages page", href: `/mosques/${mosque.slug}/messages`, icon: Megaphone },
                { label: "Website widget", href: `/mosques/${mosque.slug}/embed`, icon: Code2 },
              ].map(({ label, href, icon: SIcon }) => (
                <li key={href}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center gap-3 py-2.5 text-[15px] font-medium text-foreground transition-colors hover:text-primary"
                  >
                    <SIcon size={18} className="text-muted-foreground" />
                    <span className="flex-1">{label}</span>
                    <ArrowUpRight size={16} className="text-muted-foreground" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className={cn(approved ? "space-y-8 lg:col-span-5" : "grid gap-8 lg:col-span-12 lg:grid-cols-2")}>
          {mosque && (
            <section>
              <h2 className="pb-2 text-lg font-semibold text-foreground">Details</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px]">
                <dt className="text-muted-foreground">Address</dt>
                <dd>{mosque.address}, {mosque.zipcode} {mosque.city} {mosque.countryCode}</dd>
                <dt className="text-muted-foreground">Contact</dt>
                <dd className="break-words">{[mosque.email, mosque.phone].filter(Boolean).join(", ") || "Not set"}</dd>
                <dt className="text-muted-foreground">Capacity</dt>
                <dd>{mosque.capacityMen ?? 0} men, {mosque.capacityWomen ?? 0} women</dd>
                <dt className="text-muted-foreground">Time zone</dt>
                <dd>{mosque.timezone ?? "Not set"}</dd>
              </dl>
            </section>
          )}
          <section>
            <div className="flex items-baseline justify-between gap-3 pb-1">
              <h2 className="text-lg font-semibold text-foreground">Recent activity</h2>
              <Link href="/dashboard/activity" className="text-sm font-medium text-primary hover:underline">See all</Link>
            </div>
            {!recentAudit?.length ? (
              <p className="text-[15px] text-muted-foreground">No changes recorded yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {recentAudit.map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate text-[15px] font-medium text-foreground">{auditLabel(a.action)}</span>
                    <span className="shrink-0 text-sm text-muted-foreground">{new Date(a.createdAt).toLocaleDateString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
