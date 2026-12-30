"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Plus, Search, Trash2 } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { MosqueRow, type ListedMosque } from "@/components/mosque/mosque-row";
import { buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

/** Deleting a mosque asks first: nothing of it can be brought back. */
function DeleteMosque({ mosque }: { mosque: ListedMosque }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api.delete(`/mosques/${mosque.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-mosques"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-overview-stats"] });
    },
  });
  const ask = () => {
    if (confirm(`Delete "${mosque.name}"? This permanently removes all schedules and announcements.`)) remove.mutate();
  };
  return (
    <button
      type="button"
      onClick={ask}
      disabled={remove.isPending}
      title="Delete mosque"
      aria-label={`Delete ${mosque.name}`}
      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-700 disabled:opacity-50 dark:hover:text-red-300"
    >
      <Trash2 size={18} />
    </button>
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
      return res.data as { data: ListedMosque[] };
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
          className={cn(buttonVariants(), "md:hidden")}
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
              placeholder="Search by name, city or street"
              aria-label="Search mosques"
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(["ALL", "ONLINE", "OFFLINE"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                aria-pressed={statusFilter === st}
                className={cn(
                  "h-11 px-4 rounded-xl text-sm font-medium border transition-colors cursor-pointer",
                  statusFilter === st
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground border-border hover:bg-muted"
                )}
              >
                {st === "ALL" ? "All" : st === "ONLINE" ? "Online" : "Offline"}
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoading && (
        <Skeleton className="h-96 rounded-2xl" />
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
            className={buttonVariants()}
          >
            <Plus size={15} /> Add your first mosque
          </Link>
        </div>
      )}

      {!isLoading && mosques.length > 0 && filtered.length === 0 && (
        <div className="sanctuary-card rounded-2xl py-12 text-center text-sm text-muted-foreground">
          {search.trim() ? <>No mosques match &ldquo;{search}&rdquo;.</> : "No mosques here right now."}
        </div>
      )}

      {!isLoading && filtered.length > 0 && (
        <ul className="sanctuary-card divide-y divide-border overflow-hidden rounded-2xl">
          {filtered.map((m) => (
            <MosqueRow key={m.id} mosque={m}>
              {user?.role === "SUPER_ADMIN" && <DeleteMosque mosque={m} />}
            </MosqueRow>
          ))}
        </ul>
      )}
    </div>
  );
}
