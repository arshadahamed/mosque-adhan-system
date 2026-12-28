"use client";

import { use, useState, useSyncExternalStore } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Image as ImageIcon,
  Palette,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Tv,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

interface MosqueMeta {
  id: string;
  name: string;
  slug: string;
  status: string;
  timezone?: string;
}

interface MosqueConfigData {
  display?: Record<string, unknown>;
}

const THEME_PRESETS = [
  { id: "dark", label: "Andalusian Night", swatch: "from-[#061512] via-[#0b2a22] to-[#134e4a]" },
  { id: "green", label: "Emerald Sanctuary", swatch: "from-[#031d16] via-[#064e3b] to-[#10b981]" },
  { id: "blue", label: "Midnight Dome", swatch: "from-[#060f24] via-[#102a5c] to-[#1d4ed8]" },
  { id: "gold", label: "Warm Mihrab", swatch: "from-[#1c1305] via-[#4d330c] to-[#b47b1e]" },
  { id: "light", label: "Daylight Ivory", swatch: "from-[#f8f5ee] via-[#e7f1ec] to-[#d5e7de]" },
] as const;

const WALLPAPER_PRESETS = [
  { label: "None (Pure Celestial)", url: "" },
  { label: "Prayer Hall TV Sanctuary", url: "/images/hero-mosque-display.jpg" },
  { label: "Andalusian Courtyard", url: "/images/mosque-courtyard.jpg" },
  { label: "Sunlit Stone Mihrab", url: "/images/auth-sanctuary.jpg" },
];

const QUICK_FLASH_PRESETS = [
  "Please silence your mobile phones before Iqamah begins.",
  "Please straighten the rows and close all gaps before prayer.",
  "Jumu'ah Khutbah starts in 15 minutes — please move forward.",
  "Main parking is full — please use the community overflow lot.",
];

const noopSubscribe = () => () => {};
function useWindowOrigin(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => ""
  );
}

export default function LiveDisplayStudioPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const origin = useWindowOrigin();

  const [previewMode, setPreviewMode] = useState<
    "modern" | "classic" | "portrait" | "eid" | "media"
  >("modern");
  const [previewReloadKey, setPreviewReloadKey] = useState(0);
  const [flashMsg, setFlashMsg] = useState("");
  const [broadcastFeedback, setBroadcastFeedback] = useState("");
  const [broadcastError, setBroadcastError] = useState("");
  const [copiedUrl, setCopiedUrl] = useState("");

  // Embeddable Website Widget Builder state
  const [embedTheme, setEmbedTheme] = useState<"emerald" | "gold" | "blue" | "dark" | "light">(
    "emerald"
  );
  const [embedIqama, setEmbedIqama] = useState(true);
  const [embedHijri, setEmbedHijri] = useState(true);
  const [embedJumua, setEmbedJumua] = useState(true);
  const [embedDonate, setEmbedDonate] = useState(true);

  const { data: mosque } = useQuery({
    queryKey: ["mosque", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}`);
      return res.data.data as MosqueMeta;
    },
    enabled: !!accessToken,
  });

  const { data: config } = useQuery({
    queryKey: ["mosque-config", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/config`);
      return res.data.data as MosqueConfigData;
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
    refetchInterval: 10_000,
  });

  const broadcastMutation = useMutation({
    mutationFn: async (payload: {
      type: "config-updated" | "flash-now" | "refresh" | "play-announcement";
      message?: string;
    }) => {
      const res = await api.post(`/mosques/${id}/broadcast`, payload);
      return res.data.data as { deliveredTo: number; connectedScreens: number; type: string };
    },
    onSuccess: (d, vars) => {
      setBroadcastError("");
      const targetTxt = `${d.deliveredTo} connected screen${d.deliveredTo === 1 ? "" : "s"}`;
      if (vars.type === "flash-now") {
        setBroadcastFeedback(`Live urgent alert pushed to ${targetTxt}.`);
        setFlashMsg("");
      } else if (vars.type === "play-announcement") {
        setBroadcastFeedback(`Triggered instant Photo/Video notice showcase on ${targetTxt}.`);
      } else if (vars.type === "refresh") {
        setBroadcastFeedback(`Hard reload command pushed to ${targetTxt}.`);
      } else {
        setBroadcastFeedback(`Live data sync pushed to ${targetTxt}.`);
      }
      setTimeout(() => setBroadcastFeedback(""), 5000);
    },
    onError: () => {
      setBroadcastError("Could not send broadcast signal. Check connection and try again.");
    },
  });

  const displayPatchMutation = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      const merged = { ...(config?.display ?? {}), ...patch };
      await api.patch(`/mosques/${id}/config/display`, merged);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mosque-config", id] });
      setPreviewReloadKey((k) => k + 1);
    },
  });

  const currentTheme = (config?.display?.theme as string) || "dark";
  const currentBg = (config?.display?.bgImageUrl as string) || "";
  const connected = streamStatus?.connectedScreens ?? 0;

  const previewPath = mosque?.slug
    ? previewMode === "modern"
      ? `/mosques/${mosque.slug}`
      : previewMode === "classic"
        ? `/mosques/${mosque.slug}/classic`
        : previewMode === "portrait"
          ? `/mosques/${mosque.slug}/portrait`
          : previewMode === "eid"
            ? `/mosques/${mosque.slug}/eid`
            : `/mosques/${mosque.slug}?simulate=announcement`
    : "";

  const modernFullUrl = mosque?.slug ? `${origin}/mosques/${mosque.slug}` : "";
  const classicFullUrl = mosque?.slug ? `${origin}/mosques/${mosque.slug}/classic` : "";
  const portraitFullUrl = mosque?.slug ? `${origin}/mosques/${mosque.slug}/portrait` : "";
  const eidFullUrl = mosque?.slug ? `${origin}/mosques/${mosque.slug}/eid` : "";
  const mobileFullUrl = mosque?.slug ? `${origin}/mosques/${mosque.slug}/mobile` : "";
  const embedParams = `theme=${embedTheme}&iqama=${embedIqama ? "1" : "0"}&hijri=${embedHijri ? "1" : "0"}&jumua=${embedJumua ? "1" : "0"}&donate=${embedDonate ? "1" : "0"}`;
  const embedRelativeUrl = mosque?.slug ? `/mosques/${mosque.slug}/embed?${embedParams}` : "";
  const embedFullUrl = mosque?.slug ? `${origin}${embedRelativeUrl}` : "";
  const embedSnippet = embedFullUrl
    ? `<iframe src="${embedFullUrl}" width="100%" height="440" style="border:0;border-radius:16px;overflow:hidden" loading="lazy" title="${mosque?.name ?? "Mosque"} Prayer Times"></iframe>`
    : "";

  const handleCopy = async (val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedUrl(val);
      setTimeout(() => setCopiedUrl(""), 2000);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Link
            href={`/dashboard/mosques/${id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Hub
          </Link>
          <Lottie3DIcon name="display" size={48} />
          <div>
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              Live Display Studio
            </h1>
            <p className="text-xs text-muted-foreground">
              {mosque?.name ?? "Sanctuary"} · Real-time SSE TV control, live preview & instant alerts
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border",
              connected > 0
                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                : "bg-surface text-muted-foreground border-border"
            )}
          >
            <Radio size={13} className={cn(connected > 0 && "animate-pulse")} />
            {connected} Live Screen{connected === 1 ? "" : "s"} Connected
          </span>

          {previewPath && (
            <a
              href={previewPath}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
            >
              Launch Fullscreen TV <ArrowUpRight size={14} />
            </a>
          )}
        </div>
      </div>

      {/* Main Split: 16:9 Live Preview + Remote Broadcast Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Live Scaled 16:9 Kiosk Monitor */}
        <div className="xl:col-span-7 space-y-3">
          <div className="sanctuary-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-surface p-1 border border-border">
                <button
                  type="button"
                  onClick={() => setPreviewMode("modern")}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                    previewMode === "modern"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Modern Kiosk
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("classic")}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                    previewMode === "classic"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Classic Board
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("portrait")}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                    previewMode === "portrait"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Portrait 9:16
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("eid")}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1",
                    previewMode === "eid"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Sparkles size={12} /> Eid Special
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("media")}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                    previewMode === "media"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Media Notice
                </button>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPreviewReloadKey((k) => k + 1)}
                className="gap-1.5"
              >
                <RefreshCw size={13} /> Reload Preview
              </Button>
            </div>

            <div
              className={cn(
                "relative rounded-xl overflow-hidden border border-border bg-black shadow-2xl",
                previewMode === "portrait"
                  ? "aspect-[9/16] h-[520px] mx-auto"
                  : "w-full aspect-video"
              )}
            >
              {previewPath ? (
                <iframe
                  key={`${previewPath}-${previewReloadKey}`}
                  src={previewPath}
                  title="Live Mosque TV Kiosk Preview"
                  className="w-[142.85%] h-[142.85%] origin-top-left scale-[0.70] border-0"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm text-white/60">
                  Loading live TV preview…
                </div>
              )}
            </div>

            {/* Copyable Kiosk Endpoints */}
            {mosque?.slug && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {[
                  { label: "Modern 16:9 Kiosk URL", url: modernFullUrl },
                  { label: "Classic 16:9 Board URL", url: classicFullUrl },
                  { label: "Portrait 9:16 Totem URL", url: portraitFullUrl },
                  { label: "Eid Special URL", url: eidFullUrl },
                  { label: "Mobile Companion URL", url: mobileFullUrl },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {item.label}
                      </p>
                      <p className="text-xs font-mono text-foreground truncate">{item.url}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.url)}
                      className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-primary cursor-pointer shrink-0"
                      title="Copy URL"
                    >
                      {copiedUrl === item.url ? (
                        <Check size={14} className="text-emerald-500" />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Remote Broadcast & Instant Appearance Controls */}
        <div className="xl:col-span-5 space-y-5">
          {/* Urgent Live Flash Push */}
          <div className="sanctuary-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-[var(--islamic-gold)] flex items-center justify-center">
                <Zap size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Instant Urgent TV Broadcast
                </h2>
                <p className="text-xs text-muted-foreground">
                  Displays a glowing high-priority alert overlay across every connected hall TV for
                  25 seconds via SSE.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!flashMsg.trim()) return;
                broadcastMutation.mutate({ type: "flash-now", message: flashMsg.trim() });
              }}
              className="space-y-3"
            >
              <Input
                value={flashMsg}
                onChange={(e) => setFlashMsg(e.target.value)}
                maxLength={300}
                placeholder="Type an urgent hall announcement (e.g. Lights left on in car ABC-123)…"
              />

              <div className="flex flex-wrap gap-1.5">
                {QUICK_FLASH_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFlashMsg(preset)}
                    className="text-[11px] px-2.5 py-1 rounded-lg border border-border bg-surface text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors cursor-pointer text-left"
                  >
                    {preset.slice(0, 44)}…
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={!flashMsg.trim() || broadcastMutation.isPending}
                  className="gap-1.5"
                >
                  <Send size={14} /> Push Live Alert
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={broadcastMutation.isPending}
                  onClick={() => broadcastMutation.mutate({ type: "play-announcement" })}
                  className="gap-1.5"
                >
                  <Tv size={14} /> Play Notice Now
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={broadcastMutation.isPending}
                  onClick={() => broadcastMutation.mutate({ type: "config-updated" })}
                  className="gap-1.5"
                >
                  <Sparkles size={14} /> Sync Data
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={broadcastMutation.isPending}
                  onClick={() => broadcastMutation.mutate({ type: "refresh" })}
                  className="gap-1.5"
                >
                  <RefreshCw size={14} /> Hard Reload TVs
                </Button>
              </div>

              {broadcastFeedback && (
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
                  {broadcastFeedback}
                </p>
              )}
              {broadcastError && (
                <p className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded-xl px-3 py-2">
                  {broadcastError}
                </p>
              )}
            </form>
          </div>

          {/* Quick Theme Switcher */}
          <div className="sanctuary-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Palette size={16} className="text-primary" />
                <h2 className="text-sm font-bold text-foreground">Instant Kiosk Theme</h2>
              </div>
              <Link
                href={`/dashboard/mosques/${id}/config`}
                className="text-xs font-bold text-primary hover:underline"
              >
                Full Config →
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {THEME_PRESETS.map((t) => {
                const active = currentTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={displayPatchMutation.isPending}
                    onClick={() => displayPatchMutation.mutate({ theme: t.id })}
                    className={cn(
                      "rounded-xl p-2.5 border text-left transition-all cursor-pointer",
                      active
                        ? "border-primary ring-2 ring-primary/25 bg-primary/6"
                        : "border-border bg-surface hover:border-primary/40"
                    )}
                  >
                    <div className={cn("h-7 rounded-lg bg-gradient-to-r mb-2", t.swatch)} />
                    <p className="text-xs font-bold text-foreground truncate">{t.label}</p>
                  </button>
                );
              })}
            </div>

            {/* Quick Wallpaper Switcher */}
            <div className="pt-2 border-t border-border space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ImageIcon size={15} className="text-[var(--islamic-gold)]" />
                  <span className="text-xs font-bold text-foreground">Quick TV Wallpaper</span>
                </div>
                <Link
                  href={`/dashboard/mosques/${id}/gallery`}
                  className="text-[11px] font-bold text-primary hover:underline"
                >
                  Open Media Gallery →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {WALLPAPER_PRESETS.map((wp) => {
                  const active = currentBg === wp.url;
                  return (
                    <button
                      key={wp.label}
                      type="button"
                      disabled={displayPatchMutation.isPending}
                      onClick={() => displayPatchMutation.mutate({ bgImageUrl: wp.url })}
                      className={cn(
                        "px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-all cursor-pointer truncate",
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-surface text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Tv size={11} className="inline mr-1.5" />
                      {wp.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Embeddable Mosque Website Widget Builder */}
      {mosque?.slug && (
        <div className="sanctuary-card rounded-3xl p-5 lg:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-primary/12 text-primary flex items-center justify-center shrink-0">
                <Code2 size={18} />
              </div>
              <div>
                <h2 className="text-base font-black text-foreground">
                  Embeddable Mosque Website Widget
                </h2>
                <p className="text-xs text-muted-foreground">
                  Copy and paste this responsive HTML iframe onto your external mosque website
                  (WordPress, Wix, Squarespace, or custom HTML) for live Adhan &amp; Iqamah times.
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={() => handleCopy(embedSnippet)}
              className="gap-1.5"
            >
              {copiedUrl === embedSnippet ? (
                <>
                  <Check size={14} /> Copied HTML Code!
                </>
              ) : (
                <>
                  <Copy size={14} /> Copy Embed HTML
                </>
              )}
            </Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Widget Theme
                </p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "emerald", label: "Emerald" },
                      { id: "gold", label: "Warm Gold" },
                      { id: "blue", label: "Midnight Blue" },
                      { id: "dark", label: "Obsidian" },
                      { id: "light", label: "Daylight Ivory" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEmbedTheme(t.id)}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                        embedTheme === t.id
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-surface text-muted-foreground border-border hover:text-foreground"
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Visible Widget Sections
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: "Iqamah Column", val: embedIqama, set: setEmbedIqama },
                    { label: "Hijri Date", val: embedHijri, set: setEmbedHijri },
                    { label: "Jumu'ah Row", val: embedJumua, set: setEmbedJumua },
                    { label: "Donate Button", val: embedDonate, set: setEmbedDonate },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => opt.set((v) => !v)}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                        opt.val
                          ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : "border-border bg-surface text-muted-foreground"
                      )}
                    >
                      {opt.val ? "✓ " : ""}
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  HTML Embed Snippet
                </p>
                <pre className="rounded-2xl border border-border bg-surface p-3.5 text-xs font-mono text-foreground overflow-x-auto whitespace-pre-wrap break-all">
                  {embedSnippet}
                </pre>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-border shadow-xl bg-black/20">
                <iframe
                  key={embedRelativeUrl}
                  src={embedRelativeUrl}
                  title="Embeddable Prayer Widget Preview"
                  className="w-full h-[430px] border-0"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
