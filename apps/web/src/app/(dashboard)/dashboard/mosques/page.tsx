"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  AlarmClock,
  ArrowUpRight,
  Building2,
  Clock,
  Hash,
  Image as ImageIcon,
  Mail,
  MapPin,
  Megaphone,
  Pencil,
  Plus,
  Power,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Trash2,
  Tv,
  Users,
} from "lucide-react";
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
}

function IconBtn({
  icon: Icon,
  label,
  href,
  onClick,
  danger,
}: {
  icon: React.ElementType;
  label: string;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  const cls = cn(
    "p-1.5 rounded-lg transition-colors cursor-pointer",
    danger
      ? "text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
      : "text-muted-foreground hover:text-primary hover:bg-primary/10"
  );
  if (href) {
    return (
      <Link href={href} title={label} aria-label={label} className={cls}>
        <Icon size={15} />
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className={cls}>
      <Icon size={15} />
    </button>
  );
}

function MosqueCard({ mosque, canDelete }: { mosque: MosqueItem; canDelete: boolean }) {
  const queryClient = useQueryClient();
  const isOnline = mosque.status === "ONLINE";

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

  return (
    <div className="sanctuary-card rounded-2xl p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <Link
              href={`/dashboard/mosques/${mosque.id}`}
              className="text-base font-bold text-foreground hover:text-primary transition-colors leading-snug block truncate"
            >
              {mosque.name}
            </Link>
            {mosque.timezone && (
              <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                {mosque.timezone}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={statusMutation.isPending}
            onClick={() => statusMutation.mutate(isOnline ? "OFFLINE" : "ONLINE")}
            title={isOnline ? "Switch Offline" : "Publish Online"}
            className={cn(
              "inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 transition-all cursor-pointer disabled:opacity-50",
              isOnline
                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/20"
                : "bg-muted text-muted-foreground border-border hover:text-foreground"
            )}
          >
            <Power size={11} />
            {isOnline ? "Online" : "Offline"}
          </button>
        </div>

        <div className="space-y-1.5 mb-4">
          {mosque.address && (
            <div className="flex items-center gap-2">
              <MapPin size={13} className="text-[var(--islamic-gold)] shrink-0" />
              <span className="text-sm text-muted-foreground truncate">
                {mosque.address}, {mosque.zipcode} {mosque.city?.toUpperCase()} {mosque.countryCode}
              </span>
            </div>
          )}
          {mosque.email && (
            <div className="flex items-center gap-2">
              <Mail size={13} className="text-muted-foreground shrink-0" />
              <a
                href={`mailto:${mosque.email}`}
                className="text-sm text-primary hover:underline truncate"
              >
                {mosque.email}
              </a>
            </div>
          )}
          <div className="flex items-center gap-3 text-xs text-muted-foreground pt-0.5">
            <span className="inline-flex items-center gap-1 font-mono">
              <Hash size={12} /> {mosque.id.slice(-8)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock size={12} /> Updated {new Date(mosque.updatedAt).toLocaleDateString()}
            </span>
          </div>

          {mosque.slug && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2">
              <a
                href={`/mosques/${mosque.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-primary/25 bg-primary/8 px-2 py-0.5 text-[11px] font-bold text-primary hover:bg-primary/15 transition-colors"
              >
                <Tv size={11} /> 16:9 TV <ArrowUpRight size={10} />
              </a>
              <a
                href={`/mosques/${mosque.slug}/portrait`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                9:16 <ArrowUpRight size={10} />
              </a>
              <a
                href={`/mosques/${mosque.slug}/eid`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-[var(--islamic-gold)] hover:bg-amber-500/20 transition-colors"
              >
                <Sparkles size={10} /> Eid <ArrowUpRight size={10} />
              </a>
              <a
                href={`/mosques/${mosque.slug}/mobile`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                <Smartphone size={11} /> Mobile <ArrowUpRight size={10} />
              </a>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 pt-3 border-t border-border">
        <Link
          href={`/dashboard/mosques/${mosque.id}`}
          className="px-3 py-1.5 text-xs font-bold border border-primary/25 rounded-lg bg-primary/10 hover:bg-primary/18 text-primary transition-colors mr-1"
        >
          Command Hub
        </Link>
        <div className="w-px h-4 bg-border mx-0.5" />
        <IconBtn icon={Tv} label="Live Display Studio" href={`/dashboard/mosques/${mosque.id}/display`} />
        <IconBtn icon={AlarmClock} label="Prayer Timetable" href={`/dashboard/mosques/${mosque.id}/prayer-times`} />
        <IconBtn icon={Settings} label="Adhan & Iqamah Config" href={`/dashboard/mosques/${mosque.id}/config`} />
        <IconBtn icon={Megaphone} label="Announcements & Flash" href={`/dashboard/mosques/${mosque.id}/announcements`} />
        <IconBtn icon={Users} label="Staff & Access" href={`/dashboard/mosques/${mosque.id}/staff`} />
        <IconBtn icon={ImageIcon} label="Gallery & QR Kit" href={`/dashboard/mosques/${mosque.id}/gallery`} />
        <IconBtn icon={Pencil} label="Edit Details" href={`/dashboard/mosques/${mosque.id}/edit`} />
        {canDelete && (
          <div className="ml-auto">
            <IconBtn icon={Trash2} label="Delete mosque" onClick={handleDelete} danger />
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminMosquesPage() {
  const { accessToken, user } = useAuthStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ONLINE" | "OFFLINE">("ALL");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-mosques"],
    queryFn: async () => {
      const res = await api.get("/mosques?limit=100");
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
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-black tracking-tight text-foreground">Mosques</h1>
          {!isLoading && (
            <span className="bg-primary/12 text-primary text-xs font-bold px-2.5 py-0.5 rounded-full">
              {mosques.length} total · {onlineCount} live
            </span>
          )}
        </div>
        <Link
          href="/dashboard/mosques/new"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-primary-foreground bg-primary hover:opacity-90 rounded-xl transition-opacity"
        >
          <Plus size={15} /> Add Mosque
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
              className="pl-9 h-10"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(["ALL", "ONLINE", "OFFLINE"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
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
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      )}

      {!isLoading && mosques.length === 0 && (
        <div className="sanctuary-card rounded-3xl flex flex-col items-center justify-center py-16 text-center">
          <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center text-muted-foreground mx-auto mb-4">
            <Building2 size={28} />
          </div>
          <h3 className="text-base font-bold text-foreground mb-1">No mosques yet</h3>
          <p className="text-sm text-muted-foreground mb-4">Add your first mosque to get started.</p>
          <Link
            href="/dashboard/mosques/new"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold text-primary-foreground bg-primary hover:opacity-90 rounded-xl transition-opacity"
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
