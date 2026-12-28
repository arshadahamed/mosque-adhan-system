"use client";

import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, ChevronDown, Download, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

interface AuditRecord {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  meta?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  createdAt: string;
  actor?: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    role: string;
  } | null;
}

const ENTITY_FILTERS = [
  { key: "", label: "All Entities" },
  { key: "mosque", label: "Mosque" },
  { key: "config", label: "Config" },
  { key: "prayer_times", label: "Timetable" },
  { key: "announcement", label: "Announcements" },
  { key: "flash_message", label: "Flash" },
  { key: "event", label: "Events" },
  { key: "staff", label: "Staff" },
  { key: "gallery", label: "Gallery" },
  { key: "display", label: "Live Display" },
];

function badgeTone(action: string): string {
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

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  // Neutralise spreadsheet formula injection and escape quotes
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportAuditCsv(rows: AuditRecord[]) {
  const header = ["Timestamp", "Action", "Entity", "Entity ID", "Actor", "Role", "IP"];
  const lines = [header.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        new Date(r.createdAt).toISOString(),
        r.action,
        r.entity,
        r.entityId ?? "",
        r.actor?.email ?? "System",
        r.actor?.role ?? "",
        r.ip ?? "",
      ]
        .map(csvCell)
        .join(",")
    );
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `mawaqit-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function ActivityLogPage() {
  const { accessToken } = useAuthStore();
  const [entity, setEntity] = useState("");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [actor, setActor] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const deferredActor = useDeferredValue(actor.trim());

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["audit-logs", entity, deferredActor, fromDate, toDate],
    queryFn: async () => {
      const qs = new URLSearchParams({ limit: "200" });
      if (entity) qs.set("entity", entity);
      if (deferredActor) qs.set("actor", deferredActor);
      if (fromDate) qs.set("from", new Date(`${fromDate}T00:00:00`).toISOString());
      if (toDate) qs.set("to", new Date(`${toDate}T23:59:59`).toISOString());
      const res = await api.get(`/mosques/audit-logs?${qs.toString()}`);
      return res.data.data as AuditRecord[];
    },
    enabled: !!accessToken,
  });

  const filtered = (data ?? []).filter((row) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      row.action.toLowerCase().includes(q) ||
      row.entity.toLowerCase().includes(q) ||
      (row.actor?.email?.toLowerCase().includes(q) ?? false) ||
      (row.entityId?.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Lottie3DIcon name="security" size={52} />
          <div>
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              Activity & Audit Log
            </h1>
            <p className="text-sm text-muted-foreground">
              Immutable, sensitive-field-redacted history of mosque changes, broadcasts & RBAC edits.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!filtered.length}
            onClick={() => exportAuditCsv(filtered)}
            className="gap-1.5"
          >
            <Download size={14} />
            Export CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw size={14} className={cn(isFetching && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="sanctuary-card rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-4">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by action, entity, or ID…"
              className="pl-9 h-10"
            />
          </div>
          <Input
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            placeholder="Actor email contains…"
            aria-label="Filter by actor email"
            className="h-10 md:col-span-4"
          />
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="h-10 md:col-span-2"
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="h-10 md:col-span-2"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ENTITY_FILTERS.map((f) => (
            <button
              key={f.key || "all"}
              type="button"
              onClick={() => setEntity(f.key)}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border",
                entity === f.key
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "bg-surface text-muted-foreground border-border hover:text-foreground hover:bg-muted"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Log Stream */}
      <div className="sanctuary-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border bg-surface/60 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Activity size={14} className="text-primary" />
            <span>{filtered.length} recorded event{filtered.length === 1 ? "" : "s"}</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck size={13} /> Secrets auto-redacted
          </span>
        </div>

        {isLoading ? (
          <div className="divide-y divide-border">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="px-5 py-4 flex items-center gap-4">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-56" />
                  <Skeleton className="h-3 w-36" />
                </div>
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
            ))}
          </div>
        ) : !filtered.length ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            No audit events match your current filter.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((row) => {
              const isExpanded = expandedId === row.id;
              const actorInitials = row.actor?.email
                ? row.actor.email.slice(0, 2).toUpperCase()
                : "SY";
              return (
                <div key={row.id} className="transition-colors hover:bg-muted/30">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : row.id)}
                    className="w-full px-5 py-3.5 text-left flex flex-wrap sm:flex-nowrap items-center gap-3 cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-full bg-primary/12 text-primary text-xs font-black flex items-center justify-center shrink-0">
                      {actorInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border",
                            badgeTone(row.action)
                          )}
                        >
                          {row.action}
                        </span>
                        <span className="text-xs font-mono text-muted-foreground">
                          {row.entity}
                          {row.entityId ? ` · #${row.entityId.slice(-8)}` : ""}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 truncate">
                        <strong className="text-foreground font-semibold">
                          {row.actor?.email ?? "System"}
                        </strong>
                        {row.actor?.role ? ` (${row.actor.role})` : ""}
                        {row.ip ? ` · IP ${row.ip}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-auto">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {new Date(row.createdAt).toLocaleString()}
                      </span>
                      <ChevronDown
                        size={15}
                        className={cn(
                          "text-muted-foreground transition-transform",
                          isExpanded && "rotate-180"
                        )}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-4 pt-1">
                      <pre className="rounded-xl bg-surface border border-border p-3.5 text-xs font-mono text-muted-foreground overflow-x-auto leading-relaxed">
                        {JSON.stringify(
                          row.metadata ?? row.meta ?? { note: "No metadata payload" },
                          null,
                          2
                        )}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
