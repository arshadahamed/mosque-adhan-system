"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Code2, Copy, ExternalLink, Lock, Radio, Search, Wifi } from "lucide-react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  security?: Array<Record<string, string[]>>;
  responses?: Record<string, { description?: string }>;
}

interface OpenApiDoc {
  openapi: string;
  info: { title: string; version: string; description?: string };
  servers?: Array<{ url: string; description?: string }>;
  tags?: Array<{ name: string; description?: string }>;
  paths: Record<string, Record<string, OpenApiOperation>>;
}

const FALLBACK_ENDPOINTS: Array<{
  method: string;
  path: string;
  tag: string;
  summary: string;
  auth: boolean;
}> = [
  { method: "GET", path: "/health", tag: "System", summary: "API liveness & uptime check", auth: false },
  { method: "GET", path: "/openapi.json", tag: "System", summary: "OpenAPI 3.1 JSON specification", auth: false },
  { method: "POST", path: "/auth/login", tag: "Authentication & Security", summary: "Authenticate with email & password (JWT + 2FA)", auth: false },
  { method: "GET", path: "/auth/me", tag: "Authentication & Security", summary: "Fetch current authenticated user profile", auth: true },
  { method: "DELETE", path: "/auth/me", tag: "Authentication & Security", summary: "GDPR self-service account deletion", auth: true },
  { method: "GET", path: "/auth/sessions", tag: "Authentication & Security", summary: "List active login devices & sessions", auth: true },
  { method: "GET", path: "/auth/users", tag: "Authentication & Security", summary: "Search platform users & RBAC roles (SUPER_ADMIN)", auth: true },
  { method: "GET", path: "/mosques", tag: "Mosques & SSE Display", summary: "Search & filter public or managed mosques", auth: false },
  { method: "POST", path: "/mosques", tag: "Mosques & SSE Display", summary: "Add a mosque. It stays hidden from the public until a super admin approves it", auth: true },
  { method: "GET", path: "/mosques/approvals", tag: "Mosques & SSE Display", summary: "Mosques waiting for approval, with their photos and who added them (super admin)", auth: true },
  { method: "GET", path: "/mosques/{id}/approval-photos", tag: "Mosques & SSE Display", summary: "Which of the three photos for the approval are in", auth: true },
  { method: "PUT", path: "/mosques/{id}/approval-photos/{kind}", tag: "Mosques & SSE Display", summary: "Send or replace a photo as JPEG: outside, inside or screen", auth: true },
  { method: "POST", path: "/mosques/{id}/approve", tag: "Mosques & SSE Display", summary: "Approve a mosque and put it online, once its photos are in (super admin)", auth: true },
  { method: "POST", path: "/mosques/{id}/decline", tag: "Mosques & SSE Display", summary: "Decline a mosque with a reason its admin can read (super admin)", auth: true },
  { method: "POST", path: "/mosques/{id}/request-approval", tag: "Mosques & SSE Display", summary: "Ask again after a mosque was declined", auth: true },
  { method: "GET", path: "/mosques/{id}/stream", tag: "Mosques & SSE Display", summary: "Real-time Server-Sent Events (SSE) stream for live 4K hall TVs", auth: false },
  { method: "POST", path: "/mosques/{id}/broadcast", tag: "Mosques & SSE Display", summary: "Push instant commands to connected TVs", auth: true },
  { method: "GET", path: "/mosques/{mosqueId}/widget", tag: "Prayer Timetables & Widget", summary: "Unified live display, mobile companion & website embed payload", auth: false },
  { method: "POST", path: "/mosques/{mosqueId}/prayer-times/generate", tag: "Prayer Timetables & Widget", summary: "Generate 365-day astronomical prayer schedule", auth: true },
  { method: "POST", path: "/mosques/{mosqueId}/announcements", tag: "Announcements, Media & Events", summary: "Create TEXT, IMAGE, or VIDEO announcement with linear interval details", auth: true },
  { method: "POST", path: "/mosques/{mosqueId}/media/upload", tag: "Announcements, Media & Events", summary: "Upload binary HD photo or MP4/WebM video up to 50 MB", auth: true },
];

const METHOD_BADGE: Record<string, string> = {
  GET: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  POST: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  PATCH: "bg-amber-500/15 text-[var(--islamic-gold)] border-amber-500/30",
  DELETE: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
};

export function ApiDocsClient() {
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState("ALL");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const { data: health } = useQuery({
    queryKey: ["public-api-health"],
    queryFn: async () => {
      const res = await fetch(`${apiBase}/health`);
      if (!res.ok) return null;
      return (await res.json()) as { data?: { status?: string; uptime?: number; env?: string } };
    },
    staleTime: 30_000,
  });

  const { data: spec } = useQuery({
    queryKey: ["public-openapi-spec"],
    queryFn: async () => {
      const res = await fetch(`${apiBase}/openapi.json`);
      if (!res.ok) return null;
      return (await res.json()) as OpenApiDoc;
    },
    staleTime: 60_000,
  });

  const endpoints = useMemo(() => {
    if (!spec?.paths) return FALLBACK_ENDPOINTS;
    const list: Array<{
      method: string;
      path: string;
      tag: string;
      summary: string;
      auth: boolean;
      responses?: Record<string, { description?: string }>;
    }> = [];
    for (const [pathKey, methods] of Object.entries(spec.paths)) {
      for (const [methodKey, op] of Object.entries(methods)) {
        list.push({
          method: methodKey.toUpperCase(),
          path: pathKey,
          tag: op.tags?.[0] ?? "General",
          summary: op.summary ?? "",
          auth: Boolean(op.security?.length),
          responses: op.responses,
        });
      }
    }
    return list;
  }, [spec]);

  const tags = useMemo(() => {
    const unique = Array.from(new Set(endpoints.map((e) => e.tag)));
    return ["ALL", ...unique];
  }, [endpoints]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return endpoints.filter((e) => {
      if (activeTag !== "ALL" && e.tag !== activeTag) return false;
      if (!q) return true;
      return (
        e.path.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.method.toLowerCase().includes(q)
      );
    });
  }, [endpoints, activeTag, search]);

  const copyCurl = (method: string, path: string, auth: boolean) => {
    const key = `${method}:${path}`;
    const fullUrl = `${typeof window !== "undefined" ? window.location.origin : "http://localhost:3300"}/api/v1${path}`;
    const authFlag = auth ? ` -H "Authorization: Bearer <YOUR_JWT>"` : "";
    const cmd = `curl -X ${method} "${fullUrl}"${authFlag}`;
    navigator.clipboard.writeText(cmd).catch(() => null);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      {/* Hero Banner */}
      <div className="sanctuary-card rounded-3xl p-7 sm:p-9 flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 w-64 h-64 rounded-full bg-primary/10 blur-3xl"
        />
        <div className="flex items-start sm:items-center gap-4 relative">
          <Lottie3DIcon name="display" size={64} />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-[0.2em] px-2.5 py-0.5 rounded-full bg-primary/12 text-primary border border-primary/25">
                OpenAPI {spec?.openapi ?? "3.1.0"}
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full border",
                  health?.data?.status === "ok"
                    ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    : "bg-muted text-muted-foreground border-border"
                )}
              >
                <Wifi size={11} />
                {health?.data?.status === "ok" ? "API Live (/api/v1)" : "Spec Ready"}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              {spec?.info?.title ?? "Mawaqit Smart Mosque REST & SSE API"}
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              {spec?.info?.description ??
                "Versioned REST & Server-Sent Events endpoints powering 4K mosque kiosks, worshipper mobile apps, embeddable prayer widgets, and multi-tenant RBAC administration."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 relative">
          <a
            href={`${apiBase}/openapi.json`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border bg-surface hover:bg-muted text-xs font-bold text-foreground transition-colors"
          >
            <Code2 size={15} className="text-primary" />
            Raw openapi.json
            <ExternalLink size={12} className="text-muted-foreground" />
          </a>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setActiveTag(tag)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer",
                activeTag === tag
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              )}
            >
              {tag === "ALL" ? `All Endpoints (${endpoints.length})` : tag}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by path, method or summary…"
            className="pl-9 h-10 text-xs"
          />
        </div>
      </div>

      {/* Endpoint Cards */}
      <div className="space-y-3">
        {filtered.map((ep) => {
          const key = `${ep.method}:${ep.path}`;
          const isCopied = copiedKey === key;
          const isSse = ep.path.endsWith("/stream");
          return (
            <div
              key={key}
              className="sanctuary-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center justify-center min-w-[64px] px-2.5 py-1 rounded-lg text-[11px] font-black tracking-wider border font-mono",
                      METHOD_BADGE[ep.method] ?? "bg-muted text-foreground border-border"
                    )}
                  >
                    {ep.method}
                  </span>
                  <code className="text-xs sm:text-sm font-bold font-mono text-foreground break-all">
                    /api/v1{ep.path}
                  </code>
                  {ep.auth && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/12 text-[var(--islamic-gold)] border border-amber-500/25">
                      <Lock size={10} /> Bearer JWT
                    </span>
                  )}
                  {isSse && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                      <Radio size={10} /> Live SSE
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{ep.summary}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden lg:inline-block text-[11px] font-semibold text-muted-foreground px-2.5 py-1 rounded-lg bg-surface border border-border">
                  {ep.tag}
                </span>
                <button
                  type="button"
                  onClick={() => copyCurl(ep.method, ep.path, ep.auth)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-surface hover:bg-muted text-xs font-bold text-foreground transition-colors cursor-pointer"
                >
                  {isCopied ? (
                    <>
                      <Check size={13} className="text-emerald-500" /> Copied cURL
                    </>
                  ) : (
                    <>
                      <Copy size={13} className="text-primary" /> Copy cURL
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
