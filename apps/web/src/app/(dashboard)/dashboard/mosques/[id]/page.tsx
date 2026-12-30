"use client";

import { use, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowUpRight,
  Code2,
  Megaphone,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Tv,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { PageTitle } from "@/components/ui/page-title";
import { OnlineSwitch } from "@/components/mosque/online-switch";
import { TimetableNotices } from "@/components/mosque/timetable-notices";
import { TodayBoard } from "@/components/mosque/today-board";
import { isApproved, screenPath, type Approval } from "@/lib/approval";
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
  setupCode?: string;
}

interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
  actor?: { email: string } | null;
}

/** What people come here to do most, in their words. Every page is in the menu beside it. */
const TASKS: { icon: Lottie3DIconName; label: string; desc: string; href: string }[] = [
  { icon: "clock", label: "Change an iqamah time", desc: "For today, or from a date you choose", href: "config" },
  { icon: "megaphone", label: "Put up an announcement", desc: "A photo, a video or a line of text", href: "announcements" },
  { icon: "users", label: "Name a Friday speaker", desc: "The khateeb and the topic of the khutbah", href: "schedule" },
  { icon: "display", label: "Send a message now", desc: "It takes over the screens at once", href: "display" },
];

export default function MosqueHubPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const [pushNotice, setPushNotice] = useState("");

  const { data: mosque } = useQuery({
    queryKey: ["mosque", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}`);
      return res.data.data as MosqueDetail;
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

  const approved = isApproved(mosque);
  const screen = screenPath(mosque);
  const connectedScreens = streamStatus?.connectedScreens ?? 0;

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
          {mosque && approved && <OnlineSwitch mosque={mosque} className="mr-3" />}
          {screen && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={refreshTvMutation.isPending}
                onClick={() => refreshTvMutation.mutate()}
              >
                <RefreshCw size={16} className={cn(refreshTvMutation.isPending && "animate-spin")} />
                Refresh screens
              </Button>
              <a href={screen} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants(), "lg:hidden")}>
                Open display <ArrowUpRight size={16} />
              </a>
            </>
          )}
        </div>
      </div>

      {pushNotice && (
        <div role="status" className="rounded-xl bg-primary/12 px-4 py-3 text-[15px] font-medium text-primary">
          {pushNotice}
        </div>
      )}

      <TodayBoard mosqueId={id} heading={<h2 className="text-xl font-semibold">Today</h2>} />

      <TimetableNotices mosqueId={id} linkToTimetable />

      <section aria-labelledby="tasks">
        <h2 id="tasks" className="pb-3 text-lg font-semibold text-foreground">What would you like to do?</h2>
        <ul className="sanctuary-card grid grid-cols-1 overflow-hidden rounded-2xl sm:grid-cols-2">
          {TASKS.map((task, i) => (
            <li
              key={task.label}
              className={cn("border-border", i > 0 && "border-t", i === 1 && "sm:border-t-0", i % 2 === 1 && "sm:border-l")}
            >
              <Link
                href={`/dashboard/mosques/${id}/${task.href}`}
                className="group flex h-full items-center gap-4 p-5 transition-colors hover:bg-muted/60"
              >
                <Lottie3DIcon name={task.icon} size={52} play="hover" />
                <span className="min-w-0">
                  <span className="block text-[17px] font-semibold text-foreground group-hover:text-primary">{task.label}</span>
                  <span className="mt-0.5 block text-[15px] leading-snug text-muted-foreground">{task.desc}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {mosque && screen && (
          <section className="lg:col-span-7">
            <h2 className="pb-2 text-lg font-semibold text-foreground">Screens and pages</h2>
            <ul className="divide-y divide-border border-y border-border">
              {[
                { label: "Main TV display", href: screen, icon: Tv },
                { label: "Classic timetable display", href: screenPath(mosque, "/classic"), icon: Monitor },
                { label: "Portrait display", href: screenPath(mosque, "/portrait"), icon: Smartphone },
                { label: "Eid display", href: screenPath(mosque, "/eid"), icon: Sparkles },
                ...(approved
                  ? [
                      { label: "Mobile page", href: `/mosques/${mosque.slug}/mobile`, icon: Smartphone },
                      { label: "Messages page", href: `/mosques/${mosque.slug}/messages`, icon: Megaphone },
                      { label: "Website widget", href: `/mosques/${mosque.slug}/embed`, icon: Code2 },
                    ]
                  : []),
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

        <div className={cn(screen ? "space-y-8 lg:col-span-5" : "grid gap-8 lg:col-span-12 lg:grid-cols-2")}>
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
