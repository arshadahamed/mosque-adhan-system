"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowUpRight, Plus, Power, Search, Trash2 } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
import { ApprovalBadge } from "@/components/mosque/approval";
import { isApproved, type Approval } from "@/lib/approval";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

interface MosqueItem {
  id: string;
  slug: string;
  name: string;
  status: "ONLINE" | "OFFLINE";
  address?: string;
  zipcode?: string;
  city?: string;
  countryCode?: string;
  email?: string;
  timezone?: string;
  createdAt: string;
  updatedAt: string;
  approval?: Approval;
}

function MosqueCard({ mosque, canDelete }: { mosque: MosqueItem; canDelete: boolean }) {
  const queryClient = useQueryClient();
  const isOnline = mosque.status === "ONLINE";
  const approved = isApproved(mosque);

  const statusMutation = useMutation({
    mutationFn: async (nextStatus: "ONLINE" | "OFFLINE") => {
      await api.patch(`/mosques/${mosque.id}`, { status: nextStatus });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-mosques"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-overview-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-mosques"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/mosques/${mosque.id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-mosques"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-overview-stats"] });
    },
  });

  const handleDelete = () => {
    if (confirm(`Delete "${mosque.name}"? This permanently removes all schedules and announcements.`)) {
      deleteMutation.mutate();
    }
  };

  const manage: { label: string; path: string; icon: Lottie3DIconName }[] = [
    { label: "Display", path: "display", icon: "display" },
    { label: "Timetable", path: "prayer-times", icon: "alarm" },
    { label: "Iqamah", path: "config", icon: "clock" },
    { label: "Announce", path: "announcements", icon: "megaphone" },
  ];

  return (
    <article className="sanctuary-card flex flex-col rounded-2xl">
      <div className="group flex flex-wrap items-start gap-4 p-5 sm:flex-nowrap">
        <Lottie3DIcon name="mosque" size={56} play="hover" />
        <div className="min-w-0 flex-1 basis-[60%] sm:basis-0">
          <h2>
            <Link
              href={`/dashboard/mosques/${mosque.id}`}
              className="block text-lg sm:truncate font-semibold leading-snug text-foreground transition-colors hover:text-primary"
            >
              {mosque.name}
            </Link>
          </h2>
          <p className="truncate text-[15px] text-muted-foreground">
            {[mosque.address, mosque.city, mosque.countryCode].filter(Boolean).join(", ")}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Updated {new Date(mosque.updatedAt).toLocaleDateString()}
          </p>
        </div>
        {!approved ? (
          <ApprovalBadge approval={mosque.approval} className="ml-[72px] h-9 sm:ml-0" />
        ) : (
          <button
            type="button"
            disabled={statusMutation.isPending}
            onClick={() => statusMutation.mutate(isOnline ? "OFFLINE" : "ONLINE")}
            title={isOnline ? "Take offline" : "Put online"}
            className={cn(
              "ml-[72px] sm:ml-0 inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors disabled:opacity-50",
              isOnline
                ? "bg-primary/12 text-primary hover:bg-primary/20"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            <Power size={14} />
            {isOnline ? "Online" : "Offline"}
          </button>
        )}
      </div>

      <nav aria-label={`Manage ${mosque.name}`} className="grid grid-cols-4 border-y border-border">
        {manage.map((m) => (
          <Link
            key={m.path}
            href={`/dashboard/mosques/${mosque.id}/${m.path}`}
            className="group flex flex-col items-center gap-1 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:text-primary"
          >
            <Lottie3DIcon name={m.icon} size={36} play="hover" />
            {m.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-1 px-3 py-2 text-sm font-medium">
        <Link
          href={`/dashboard/mosques/${mosque.id}`}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-primary hover:underline"
        >
          All settings
        </Link>
        {approved && (
          <>
            <a
              href={`/mosques/${mosque.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-primary hover:underline"
            >
              Open display <ArrowUpRight size={14} />
            </a>
            <a
              href={`/mosques/${mosque.slug}/mobile`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden min-h-11 items-center gap-1 rounded-lg px-2 text-primary hover:underline sm:inline-flex"
            >
              Mobile page <ArrowUpRight size={14} />
            </a>
          </>
        )}
        {canDelete && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            title="Delete mosque"
            aria-label={`Delete ${mosque.name}`}
            className="ml-auto flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-600 disabled:opacity-50"
          >
            <Trash2 size={17} />
          </button>
        )}
      </div>
    </article>
  );
}

export default function AdminMosquesPage() {
  const { accessToken, user } = useAuthStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ONLINE" | "OFFLINE">("ALL");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-mosques"],
    queryFn: async () => {
      const res = await api.get("/mosques?mine=true&limit=100");
      return res.data as { data: MosqueItem[] };
    },
    enabled: !!accessToken,
  });

  const mosques = data?.data ?? [];
  const filtered = mosques.filter((m) => {
    if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      m.name.toLowerCase().includes(q) ||
      (m.city?.toLowerCase().includes(q) ?? false) ||
      (m.address?.toLowerCase().includes(q) ?? false)
    );
  });

  const onlineCount = mosques.filter((m) => m.status === "ONLINE").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle
          icon="mosque"
          title="Mosques"
          description={isLoading ? undefined : `${mosques.length} in total, ${onlineCount} online`}
        />
        <Link
          href="/dashboard/mosques/new"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 sm:hidden"
        >
          <Plus size={18} /> Add mosque
        </Link>
      </div>

      {/* Search & Status Filter */}
      {!isLoading && mosques.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search mosque by name, city, or street…"
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(["ALL", "ONLINE", "OFFLINE"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "h-11 px-4 rounded-xl text-sm font-medium border transition-colors cursor-pointer",
                  statusFilter === st
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-surface text-muted-foreground border-border hover:text-foreground"
                )}
              >
                {st === "ALL" ? "All" : st === "ONLINE" ? "Online" : "Offline"}
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoading && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-60 rounded-2xl" />
          ))}
        </div>
      )}

      {!isLoading && mosques.length === 0 && (
        <div className="sanctuary-card rounded-3xl flex flex-col items-center justify-center py-16 text-center">
          <Lottie3DIcon name="mosque" size={96} />
          <h3 className="text-base font-semibold text-foreground mb-1">No mosques yet</h3>
          <p className="mb-4 max-w-[46ch] text-[15px] text-muted-foreground">
            Add yours to get started. The public sees it once a site administrator has approved it.
          </p>
          <Link
            href="/dashboard/mosques/new"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-primary-foreground bg-primary hover:opacity-90 rounded-xl transition-opacity"
          >
            <Plus size={15} /> Add your first mosque
          </Link>
        </div>
      )}

      {!isLoading && mosques.length > 0 && filtered.length === 0 && (
        <div className="sanctuary-card rounded-2xl py-12 text-center text-sm text-muted-foreground">
          No mosques match &ldquo;{search}&rdquo;.
        </div>
      )}

      {!isLoading && filtered.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((m) => (
            <MosqueCard key={m.id} mosque={m} canDelete={user?.role === "SUPER_ADMIN"} />
          ))}
        </div>
      )}
    </div>
  );
}
