"use client";

import { use, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  MapPin,
  Megaphone,
  Pencil,
  Play,
  Power,
  Radio,
  Save,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Type,
  Upload,
  User,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import {
  DEFAULT_SHOWCASE_CONFIG,
  formatDurationShort,
  parseYouTubeEmbedUrl,
  resolveSafeMediaUrl,
  type AnnouncementAccent,
  type AnnouncementDetails,
  type AnnouncementLayout,
  type AnnouncementShowcaseConfig,
  type MediaAnnouncementItem,
} from "@/lib/display-utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleField, YesNoToggle } from "@/components/ui/toggle";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const fmSchema = z.object({
  content: z.string().min(1, "Content required"),
  enabled: z.boolean(),
});
type FmForm = z.infer<typeof fmSchema>;

interface AnnouncementRecord extends MediaAnnouncementItem {
  enabled: boolean;
  onMainScreen: boolean;
  onMobile: boolean;
}

interface FlashMessageItem {
  id: string;
  content: string;
  enabled: boolean;
}

interface GalleryImage {
  id: string;
  url: string;
  kind: string;
}

const BUILTIN_PHOTOS = [
  { label: "Andalusian Courtyard", url: "/images/mosque-courtyard.jpg" },
  { label: "Prayer Hall Sanctuary", url: "/images/hero-mosque-display.jpg" },
  { label: "Sunlit Mihrab", url: "/images/auth-sanctuary.jpg" },
];

const GAP_PRESETS = [
  { label: "Continuous (0s)", secs: 0 },
  { label: "30s Gap", secs: 30 },
  { label: "1m Gap", secs: 60 },
  { label: "1m 30s Gap", secs: 90 },
  { label: "2m Gap", secs: 120 },
  { label: "3m Gap", secs: 180 },
  { label: "5m Gap", secs: 300 },
  { label: "10m Gap", secs: 600 },
];

const DURATION_PRESETS = [10, 15, 20, 30, 45, 60];

const CATEGORY_PRESETS = [
  "Community Notice",
  "Khutbah & Lecture",
  "Charity Appeal",
  "Quran & Youth",
  "Event Spotlight",
  "Urgent Reminder",
];

const ACCENT_OPTIONS: Array<{ id: AnnouncementAccent; label: string; dot: string }> = [
  { id: "gold", label: "Royal Gold", dot: "bg-amber-400" },
  { id: "emerald", label: "Emerald", dot: "bg-emerald-400" },
  { id: "sky", label: "Celestial Blue", dot: "bg-sky-400" },
  { id: "amber", label: "Warm Amber", dot: "bg-orange-400" },
  { id: "rose", label: "Crimson Alert", dot: "bg-rose-400" },
];

function getErrMsg(err: unknown): string {
  if (
    typeof err === "object" &&
    err !== null &&
    "response" in err &&
    typeof (err as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error
      ?.message === "string"
  ) {
    return (err as { response: { data: { error: { message: string } } } }).response.data.error
      .message;
  }
  return "Operation failed.";
}

// ── Linear Display Interval Studio Panel ───────────────────────────────────────

function LinearIntervalStudio({
  id,
  mosqueSlug,
  existingContentConfig,
  activeAnnouncements,
  onSaved,
}: {
  id: string;
  mosqueSlug?: string;
  existingContentConfig: Record<string, unknown>;
  activeAnnouncements: AnnouncementRecord[];
  onSaved: () => void;
}) {
  const savedShowcase = (existingContentConfig.announcementShowcase ??
    {}) as AnnouncementShowcaseConfig;

  const [enabled, setEnabled] = useState<boolean>(
    savedShowcase.enabled ?? DEFAULT_SHOWCASE_CONFIG.enabled
  );
  const [intervalGapSec, setIntervalGapSec] = useState<number>(
    savedShowcase.intervalGapSec ?? DEFAULT_SHOWCASE_CONFIG.intervalGapSec
  );
  const [defaultDurationSec, setDefaultDurationSec] = useState<number>(
    savedShowcase.defaultDurationSec ?? DEFAULT_SHOWCASE_CONFIG.defaultDurationSec
  );
  const [pauseBeforeAdhanMins, setPauseBeforeAdhanMins] = useState<number>(
    savedShowcase.pauseBeforeAdhanMins ?? DEFAULT_SHOWCASE_CONFIG.pauseBeforeAdhanMins
  );
  const [showPrayerMiniBar, setShowPrayerMiniBar] = useState<boolean>(
    savedShowcase.showPrayerMiniBar ?? DEFAULT_SHOWCASE_CONFIG.showPrayerMiniBar
  );
  const [showProgressBar, setShowProgressBar] = useState<boolean>(
    savedShowcase.showProgressBar ?? DEFAULT_SHOWCASE_CONFIG.showProgressBar
  );
  const [allowVideoSound, setAllowVideoSound] = useState<boolean>(
    savedShowcase.allowVideoSound ?? DEFAULT_SHOWCASE_CONFIG.allowVideoSound
  );
  const [defaultLayout, setDefaultLayout] = useState<AnnouncementLayout>(
    savedShowcase.defaultLayout ?? DEFAULT_SHOWCASE_CONFIG.defaultLayout
  );
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const saveSettings = async () => {
    setStatus("saving");
    try {
      const mergedContent = {
        ...existingContentConfig,
        announcementShowcase: {
          enabled,
          intervalGapSec: Math.max(0, Math.min(3600, Math.round(intervalGapSec))),
          defaultDurationSec: Math.max(5, Math.min(300, Math.round(defaultDurationSec))),
          pauseBeforeAdhanMins: Math.max(0, Math.min(30, Math.round(pauseBeforeAdhanMins))),
          showPrayerMiniBar,
          showProgressBar,
          allowVideoSound,
          defaultLayout,
        },
      };
      await api.patch(`/mosques/${id}/config/content`, mergedContent);
      onSaved();
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 3500);
    } catch {
      setStatus("error");
    }
  };

  const mainItems = activeAnnouncements.filter((a) => a.enabled && a.onMainScreen);
  const totalCycleSec = mainItems.reduce(
    (sum, a) => sum + Math.max(0, intervalGapSec) + Math.max(5, a.durationSec ?? defaultDurationSec),
    0
  );

  return (
    <div className="sanctuary-card rounded-3xl p-5 border-primary/25 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-primary/12 text-primary flex items-center justify-center shrink-0">
            <Sliders size={18} />
          </div>
          <div>
            <h2 className="text-base font-black text-foreground flex items-center gap-2">
              Linear Display Interval &amp; Showcase Controls
              <span
                className={cn(
                  "text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border",
                  enabled
                    ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    : "bg-muted text-muted-foreground border-border"
                )}
              >
                {enabled ? "Live Rotation Active" : "Showcase Paused"}
              </span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Display Photo, Video &amp; Text announcements full-screen on TVs in exact linear order
              with configurable prayer-board gaps between each notice.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mosqueSlug && (
            <a
              href={`/mosques/${mosqueSlug}?simulate=announcement`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
            >
              <Eye size={13} /> Preview Showcase <ArrowUpRight size={13} />
            </a>
          )}
          <Button
            type="button"
            size="sm"
            disabled={status === "saving"}
            onClick={saveSettings}
            className="gap-1.5"
          >
            <Save size={13} />
            {status === "saving" ? "Saving…" : "Save Interval Settings"}
          </Button>
        </div>
      </div>

      {status === "saved" && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 size={14} /> Linear interval showcase settings saved &amp; synced live to all connected TVs!
        </div>
      )}
      {status === "error" && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-500">
          Could not save interval settings. Please try again.
        </div>
      )}

      {/* Linear Interval Gap Presets + Exact Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3 rounded-2xl border border-border bg-surface/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-foreground">
                Linear Gap Between Announcements
              </p>
              <p className="text-[11px] text-muted-foreground">
                How long the live Prayer Board stays on screen between each Photo/Video notice.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Input
                type="number"
                min={0}
                max={3600}
                value={intervalGapSec}
                onChange={(e) => setIntervalGapSec(Math.max(0, Number(e.target.value) || 0))}
                className="w-24 h-9 font-mono text-xs text-center"
              />
              <span className="text-xs font-bold text-muted-foreground">sec</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GAP_PRESETS.map((p) => (
              <button
                key={p.secs}
                type="button"
                onClick={() => setIntervalGapSec(p.secs)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer",
                  intervalGapSec === p.secs
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground border-border hover:text-foreground"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Live Visual Linear Timeline Diagram */}
          <div className="pt-2 border-t border-border space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-foreground flex items-center gap-1.5">
                <Clock size={12} className="text-primary" />
                Linear Playback Schedule ({mainItems.length} active on TV)
              </span>
              {totalCycleSec > 0 && (
                <span className="font-mono font-bold text-[var(--islamic-gold)]">
                  Full Cycle: {formatDurationShort(totalCycleSec)}
                </span>
              )}
            </div>

            {mainItems.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">
                Add at least one active Photo, Video, or Text announcement below to activate the
                linear rotation.
              </p>
            ) : (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {mainItems.slice(0, 5).map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-1.5 shrink-0">
                    {intervalGapSec > 0 && (
                      <span className="rounded-lg border border-border bg-card px-2 py-1 text-[10px] font-bold text-muted-foreground">
                        🕌 Prayer Board · {formatDurationShort(intervalGapSec)}
                      </span>
                    )}
                    <span className="text-muted-foreground text-xs">→</span>
                    <span
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-[10px] font-black",
                        item.type === "VIDEO"
                          ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : item.type === "IMAGE"
                            ? "border-amber-500/35 bg-amber-500/12 text-amber-600 dark:text-amber-300"
                            : "border-primary/35 bg-primary/12 text-primary"
                      )}
                    >
                      #{idx + 1} {item.type === "VIDEO" ? "🎬" : item.type === "IMAGE" ? "🖼️" : "📣"}{" "}
                      {item.title.slice(0, 16)}
                      {item.title.length > 16 ? "…" : ""} ·{" "}
                      {formatDurationShort(item.durationSec ?? defaultDurationSec)}
                    </span>
                  </div>
                ))}
                {mainItems.length > 5 && (
                  <span className="text-[11px] font-bold text-muted-foreground shrink-0">
                    +{mainItems.length - 5} more → Repeat
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls: Master Switches + Safety & Layout */}
        <div className="lg:col-span-5 space-y-3 rounded-2xl border border-border bg-surface/60 p-4">
          <ToggleField
            label="Full-Screen Media Showcase"
            description="Automatically displays photos & videos full-screen on the linear gap."
            checked={enabled}
            onChange={setEnabled}
          />
          <ToggleField
            label="Pin Clock & Next Prayer Bar"
            description="Keeps live time & Adhan countdown visible while media plays."
            checked={showPrayerMiniBar}
            onChange={setShowPrayerMiniBar}
          />
          <ToggleField
            label="Show Linear Countdown Bar"
            description="Displays remaining seconds & interval indicator at bottom."
            checked={showProgressBar}
            onChange={setShowProgressBar}
          />
          <ToggleField
            label="Allow Video Sound on TV"
            description="Unmutes videos that have audio enabled (if TV browser allows)."
            checked={allowVideoSound}
            onChange={setAllowVideoSound}
          />

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Default Dur (s)
              </label>
              <Input
                type="number"
                min={5}
                max={300}
                value={defaultDurationSec}
                onChange={(e) => setDefaultDurationSec(Number(e.target.value) || 20)}
                className="mt-1 h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Pre-Adhan Pause
              </label>
              <Input
                type="number"
                min={0}
                max={30}
                value={pauseBeforeAdhanMins}
                onChange={(e) => setPauseBeforeAdhanMins(Number(e.target.value) || 0)}
                className="mt-1 h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Default Layout
              </label>
              <select
                value={defaultLayout}
                onChange={(e) => setDefaultLayout(e.target.value as AnnouncementLayout)}
                className="mt-1 w-full h-9 rounded-xl border border-border bg-[var(--input-bg)] px-2 text-xs text-foreground"
              >
                <option value="split">Split + Details</option>
                <option value="cinema">Cinema Bar</option>
                <option value="card">Editorial Card</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main Announcements & Media Tab ────────────────────────────────────────────

function AnnouncementsTab({ id, mosqueSlug }: { id: string; mosqueSlug?: string }) {
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const qKey = ["announcements", id];

  const [editing, setEditing] = useState<AnnouncementRecord | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [apiError, setApiError] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [uploadingKind, setUploadingKind] = useState<"image" | "video" | null>(null);

  // Controlled Editor Form State
  const [annType, setAnnType] = useState<"TEXT" | "IMAGE" | "VIDEO">("IMAGE");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [content, setContent] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [durationSec, setDurationSec] = useState(25);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [annEnabled, setAnnEnabled] = useState(true);
  const [annMain, setAnnMain] = useState(true);
  const [annMobile, setAnnMobile] = useState(true);

  // Structured Details & Display Modification Options
  const [category, setCategory] = useState("Community Notice");
  const [dateLabel, setDateLabel] = useState("");
  const [location, setLocation] = useState("");
  const [speakerOrContact, setSpeakerOrContact] = useState("");
  const [qrUrl, setQrUrl] = useState("");
  const [layout, setLayout] = useState<AnnouncementLayout>("split");
  const [mediaFit, setMediaFit] = useState<"contain" | "cover">("contain");
  const [accentColor, setAccentColor] = useState<AnnouncementAccent>("gold");
  const [muted, setMuted] = useState(true);
  const [loop, setLoop] = useState(true);
  const [showDetails, setShowDetails] = useState(true);

  const photoFileRef = useRef<HTMLInputElement | null>(null);
  const videoFileRef = useRef<HTMLInputElement | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: qKey,
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/announcements`);
      return res.data.data as AnnouncementRecord[];
    },
    enabled: !!accessToken,
  });

  const { data: configData } = useQuery({
    queryKey: ["mosque-config", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/config`);
      return (res.data.data ?? {}) as Record<string, Record<string, unknown>>;
    },
    enabled: !!accessToken,
  });

  const { data: galleryImages } = useQuery({
    queryKey: ["mosque-images", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/images`);
      return (res.data.data ?? []) as GalleryImage[];
    },
    enabled: !!accessToken,
  });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 4000);
  };

  const createMutation = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      await api.post(`/mosques/${id}/announcements`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setShowForm(false);
      setApiError("");
      showToast("Announcement created & synced to live displays!");
    },
    onError: (e: unknown) => setApiError(getErrMsg(e)),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ annId, body }: { annId: string; body: Record<string, unknown> }) => {
      await api.patch(`/mosques/${id}/announcements/${annId}`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setEditing(null);
      setShowForm(false);
      setApiError("");
      showToast("Announcement updated & synced live!");
    },
    onError: (e: unknown) => setApiError(getErrMsg(e)),
  });

  const inlineToggleMutation = useMutation({
    mutationFn: async ({ annId, enabled }: { annId: string; enabled: boolean }) => {
      await api.patch(`/mosques/${id}/announcements/${annId}`, { enabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setApiError("");
    },
    onError: (e: unknown) => setApiError(getErrMsg(e)),
  });

  const reorderMutation = useMutation({
    mutationFn: async (orderedIds: string[]) => {
      await api.patch(`/mosques/${id}/announcements/reorder`, { orderedIds });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qKey }),
    onError: (e: unknown) => setApiError(getErrMsg(e)),
  });

  const bulkMutation = useMutation({
    mutationFn: async ({ ids, enabled }: { ids: string[]; enabled: boolean }) => {
      await api.patch(`/mosques/${id}/announcements/bulk`, { ids, enabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setSelectedIds([]);
      setApiError("");
    },
    onError: (e: unknown) => setApiError(getErrMsg(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (annId: string) => {
      await api.delete(`/mosques/${id}/announcements/${annId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setSelectedIds((prev) => prev.filter((x) => data?.some((d) => d.id === x)));
    },
  });

  const playNowMutation = useMutation({
    mutationFn: async (announcementId: string) => {
      const res = await api.post(`/mosques/${id}/broadcast`, {
        type: "play-announcement",
        announcementId,
      });
      return res.data.data as { deliveredTo: number };
    },
    onSuccess: (res) => {
      showToast(
        `Broadcasted live to ${res.deliveredTo} connected TV screen${res.deliveredTo === 1 ? "" : "s"}!`
      );
    },
    onError: (e: unknown) => setApiError(getErrMsg(e)),
  });

  const handleMediaFileUpload = async (file: File, kind: "image" | "video") => {
    if (!accessToken) return;
    setUploadingKind(kind);
    setApiError("");
    try {
      const res = await fetch(`${API_BASE}/mosques/${id}/media/upload`, {
        method: "POST",
        headers: {
          "Content-Type": file.type || (kind === "video" ? "video/mp4" : "image/jpeg"),
          Authorization: `Bearer ${accessToken}`,
        },
        body: file,
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: { url: string; mediaKind: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data?.url) {
        throw new Error(json.error?.message || "Upload failed");
      }
      if (kind === "video") {
        setVideoUrl(json.data.url);
        setAnnType("VIDEO");
      } else {
        setImageUrl(json.data.url);
      }
      showToast(`${kind === "video" ? "Video" : "Photo"} uploaded cleanly!`);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Media upload failed.");
    } finally {
      setUploadingKind(null);
    }
  };

  const openCreate = (presetType: "TEXT" | "IMAGE" | "VIDEO" = "IMAGE") => {
    setEditing(null);
    setAnnType(presetType);
    setTitle("");
    setSubtitle("");
    setContent("");
    setImageUrl("");
    setVideoUrl("");
    setDurationSec(presetType === "VIDEO" ? 30 : 20);
    setStartsAt("");
    setEndsAt("");
    setAnnEnabled(true);
    setAnnMain(true);
    setAnnMobile(true);
    setCategory(presetType === "VIDEO" ? "Video Message" : "Community Notice");
    setDateLabel("");
    setLocation("");
    setSpeakerOrContact("");
    setQrUrl("");
    setLayout(presetType === "TEXT" ? "card" : "split");
    setMediaFit("contain");
    setAccentColor(presetType === "VIDEO" ? "emerald" : "gold");
    setMuted(true);
    setLoop(true);
    setShowDetails(true);
    setShowForm(true);
    setApiError("");
  };

  const openEdit = (ann: AnnouncementRecord) => {
    const d = (ann.details ?? {}) as AnnouncementDetails;
    setEditing(ann);
    setAnnType(ann.type ?? "TEXT");
    setTitle(ann.title);
    setSubtitle(ann.subtitle ?? "");
    setContent(ann.content ?? "");
    setImageUrl(ann.imageUrl ?? "");
    setVideoUrl(ann.videoUrl ?? "");
    setDurationSec(ann.durationSec ?? 25);
    setStartsAt(ann.startsAt ? ann.startsAt.slice(0, 16) : "");
    setEndsAt(ann.endsAt ? ann.endsAt.slice(0, 16) : "");
    setAnnEnabled(ann.enabled ?? true);
    setAnnMain(ann.onMainScreen ?? true);
    setAnnMobile(ann.onMobile ?? true);
    setCategory(d.category ?? "Community Notice");
    setDateLabel(d.dateLabel ?? "");
    setLocation(d.location ?? "");
    setSpeakerOrContact(d.speakerOrContact ?? "");
    setQrUrl(d.qrUrl ?? "");
    setLayout(d.layout ?? (ann.type === "TEXT" ? "card" : "split"));
    setMediaFit(d.mediaFit ?? "contain");
    setAccentColor(d.accentColor ?? (ann.type === "VIDEO" ? "emerald" : "gold"));
    setMuted(d.muted !== false);
    setLoop(d.loop !== false);
    setShowDetails(d.showDetails !== false);
    setShowForm(true);
    setApiError("");
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    if (!title.trim()) {
      setApiError("Please enter an announcement headline title.");
      return;
    }
    if (annType === "IMAGE" && !imageUrl.trim()) {
      setApiError("Please upload a photo, paste a photo URL, or pick from the gallery.");
      return;
    }
    if (annType === "VIDEO" && !videoUrl.trim()) {
      setApiError("Please upload an MP4/WebM video or paste a video / YouTube link.");
      return;
    }

    const detailsPayload: AnnouncementDetails = {
      category: category.trim() || undefined,
      dateLabel: dateLabel.trim() || undefined,
      location: location.trim() || undefined,
      speakerOrContact: speakerOrContact.trim() || undefined,
      qrUrl: qrUrl.trim() || null,
      layout,
      mediaFit,
      accentColor,
      muted,
      loop,
      showDetails,
    };

    const body: Record<string, unknown> = {
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      type: annType,
      content: content.trim() || null,
      imageUrl: imageUrl.trim() || null,
      videoUrl: annType === "VIDEO" ? videoUrl.trim() || null : null,
      details: detailsPayload,
      durationSec: Math.max(5, Math.min(300, Math.round(durationSec))),
      startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
      endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
      enabled: annEnabled,
      onMainScreen: annMain,
      onMobile: annMobile,
    };

    if (editing) updateMutation.mutate({ annId: editing.id, body });
    else createMutation.mutate(body);
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    if (!data) return;
    const target = index + delta;
    if (target < 0 || target >= data.length) return;
    const ids = data.map((a) => a.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderMutation.mutate(ids);
  };

  const toggleSelect = (annId: string) => {
    setSelectedIds((prev) =>
      prev.includes(annId) ? prev.filter((x) => x !== annId) : [...prev, annId]
    );
  };

  const totalCount = data?.length ?? 0;
  const enabledCount = data?.filter((a) => a.enabled).length ?? 0;
  const enabledPct = Math.min(100, (enabledCount / 15) * 100);
  const safePreviewImage = resolveSafeMediaUrl(imageUrl);
  const safePreviewVideo = resolveSafeMediaUrl(videoUrl);
  const previewYoutube = parseYouTubeEmbedUrl(safePreviewVideo, { muted: true, loop: true });
  const isBusy = createMutation.isPending || updateMutation.isPending || uploadingKind !== null;

  return (
    <div className="space-y-5">
      {/* 1. Linear Display Interval & Showcase Studio */}
      <LinearIntervalStudio
        key={configData ? "config-loaded" : "config-init"}
        id={id}
        mosqueSlug={mosqueSlug}
        existingContentConfig={configData?.content ?? {}}
        activeAnnouncements={data ?? []}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ["mosque-config", id] })}
      />

      {toastMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 size={15} /> {toastMsg}
        </div>
      )}

      {/* 2. Quota Bar + Quick Add Photo / Video / Text Buttons */}
      <div className="sanctuary-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5 flex-1 min-w-[220px]">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-foreground">
              Active Screen Quota:{" "}
              <strong className={enabledCount >= 15 ? "text-red-500" : "text-primary"}>
                {enabledCount} / 15 enabled
              </strong>
            </span>
            <span className="text-muted-foreground">{totalCount} / 50 stored</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                enabledCount >= 15
                  ? "bg-red-500"
                  : enabledCount >= 12
                    ? "bg-amber-500"
                    : "bg-primary"
              )}
              style={{ width: `${enabledPct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => openCreate("IMAGE")}
            disabled={totalCount >= 50}
            className="gap-1.5"
          >
            <ImageIcon size={14} /> + Photo Notice
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => openCreate("VIDEO")}
            disabled={totalCount >= 50}
            className="gap-1.5"
          >
            <Film size={14} /> + Video Message
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => openCreate("TEXT")}
            disabled={totalCount >= 50}
            className="gap-1.5"
          >
            <Type size={14} /> + Text Notice
          </Button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-primary">
            {selectedIds.length} announcement{selectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={bulkMutation.isPending}
              onClick={() => bulkMutation.mutate({ ids: selectedIds, enabled: true })}
            >
              Enable Selected
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkMutation.isPending}
              onClick={() => bulkMutation.mutate({ ids: selectedIds, enabled: false })}
            >
              Disable Selected
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
          </div>
        </div>
      )}

      {apiError && !showForm && (
        <p className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded-xl px-3.5 py-2.5">
          {apiError}
        </p>
      )}

      {/* 3. Rich Photo / Video / Text Creator & Modifier Form + Live TV Mini-Preview */}
      {showForm && (
        <div className="sanctuary-card rounded-3xl p-5 lg:p-6 space-y-5 border-primary/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-black text-foreground">
                {editing ? "Modify Media Announcement" : "Create Photo, Video or Text Announcement"}
              </h3>
              <p className="text-xs text-muted-foreground">
                Customize media, clear readable details, layout, and exact on-screen duration.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
              }}
            >
              Close
            </Button>
          </div>

          <form onSubmit={handleFormSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Left 8 cols: Form Controls */}
            <div className="xl:col-span-8 space-y-5">
              {/* Media Type Selector */}
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    id: "IMAGE" as const,
                    label: "Photo Poster",
                    desc: "Upload or link HD photo",
                    icon: ImageIcon,
                  },
                  {
                    id: "VIDEO" as const,
                    label: "Video Message",
                    desc: "MP4/WebM or YouTube",
                    icon: Film,
                  },
                  {
                    id: "TEXT" as const,
                    label: "Text Notice",
                    desc: "Big-type editorial card",
                    icon: Type,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = annType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setAnnType(opt.id);
                        if (opt.id === "TEXT") setLayout("card");
                        else if (layout === "card") setLayout("split");
                      }}
                      className={cn(
                        "rounded-2xl border p-3 text-left transition-all cursor-pointer",
                        active
                          ? "border-primary bg-primary/10 ring-2 ring-primary/25"
                          : "border-border bg-surface hover:border-primary/40"
                      )}
                    >
                      <Icon size={17} className={active ? "text-primary" : "text-muted-foreground"} />
                      <p className="text-xs font-black text-foreground mt-1.5">{opt.label}</p>
                      <p className="text-[11px] text-muted-foreground">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>

              {/* Photo Upload / URL / Gallery Picker */}
              {annType === "IMAGE" && (
                <div className="rounded-2xl border border-border bg-surface/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-black uppercase tracking-wider text-foreground">
                      Photo Source (Upload, URL, or Gallery) *
                    </label>
                    <input
                      ref={photoFileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(ev) => {
                        const f = ev.target.files?.[0];
                        if (f) handleMediaFileUpload(f, "image");
                        ev.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingKind !== null}
                      onClick={() => photoFileRef.current?.click()}
                      className="gap-1.5"
                    >
                      <Upload size={13} />
                      {uploadingKind === "image" ? "Uploading Photo…" : "Upload Photo File"}
                    </Button>
                  </div>

                  <Input
                    value={imageUrl}
                    onChange={(ev) => setImageUrl(ev.target.value)}
                    placeholder="https://cdn.example.com/poster.jpg or /images/mosque-courtyard.jpg"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      ...BUILTIN_PHOTOS,
                      ...(galleryImages ?? []).slice(0, 6).map((g, i) => ({
                        label: `Gallery #${i + 1}`,
                        url: g.url,
                      })),
                    ].map((pick) => (
                      <button
                        key={pick.url}
                        type="button"
                        onClick={() => setImageUrl(pick.url)}
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer",
                          imageUrl === pick.url
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {pick.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Video Upload / Direct URL / YouTube + Optional Poster */}
              {annType === "VIDEO" && (
                <div className="rounded-2xl border border-border bg-surface/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-black uppercase tracking-wider text-foreground">
                      Video Source (Upload MP4/WebM or Paste Video / YouTube URL) *
                    </label>
                    <input
                      ref={videoFileRef}
                      type="file"
                      accept="video/mp4,video/webm,video/ogg"
                      className="hidden"
                      onChange={(ev) => {
                        const f = ev.target.files?.[0];
                        if (f) handleMediaFileUpload(f, "video");
                        ev.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingKind !== null}
                      onClick={() => videoFileRef.current?.click()}
                      className="gap-1.5"
                    >
                      <Upload size={13} />
                      {uploadingKind === "video" ? "Uploading Video…" : "Upload Video (≤ 50MB)"}
                    </Button>
                  </div>

                  <Input
                    value={videoUrl}
                    onChange={(ev) => setVideoUrl(ev.target.value)}
                    placeholder="https://cdn.example.com/announcement.mp4 or https://youtube.com/watch?v=..."
                  />

                  {previewYoutube && (
                    <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      ✓ YouTube link detected — will auto-embed cleanly on the display!
                    </p>
                  )}

                  <div className="pt-2 border-t border-border space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Optional Video Thumbnail / Poster Image
                      </label>
                      <input
                        ref={photoFileRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={(ev) => {
                          const f = ev.target.files?.[0];
                          if (f) handleMediaFileUpload(f, "image");
                          ev.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => photoFileRef.current?.click()}
                        className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                      >
                        Upload Poster
                      </button>
                    </div>
                    <Input
                      value={imageUrl}
                      onChange={(ev) => setImageUrl(ev.target.value)}
                      placeholder="Optional poster image URL shown while video loads"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Clear Headline, Subtitle & Detailed Body */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Headline Title <span className="text-red-500">*</span>
                  </label>
                  <Input
                    value={title}
                    onChange={(ev) => setTitle(ev.target.value)}
                    placeholder="e.g. Community Quran Night & Dinner"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Short Highlight Subtitle
                  </label>
                  <Input
                    value={subtitle}
                    onChange={(ev) => setSubtitle(ev.target.value)}
                    placeholder="e.g. Open to all families · Free registration"
                    className="mt-1"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Clear Announcement Details (Shown Large on Display)
                </label>
                <textarea
                  value={content}
                  onChange={(ev) => setContent(ev.target.value)}
                  rows={3}
                  placeholder="Write clear, easy-to-read details that worshippers can understand from across the prayer hall…"
                  className="mt-1 w-full rounded-xl border border-border bg-[var(--input-bg)] px-3.5 py-2 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              {/* Structured Info Chips for 1-Second Readability on TV */}
              <div className="rounded-2xl border border-border bg-surface/60 p-4 space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-foreground">
                  Structured Display Highlights (Optional — Shown as Clear Info Cards)
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_PRESETS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer",
                        category === cat
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Category Badge Label
                    </label>
                    <Input
                      value={category}
                      onChange={(ev) => setCategory(ev.target.value)}
                      placeholder="Community Notice"
                      className="mt-1 h-9 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Date &amp; Time Highlight
                    </label>
                    <Input
                      value={dateLabel}
                      onChange={(ev) => setDateLabel(ev.target.value)}
                      placeholder="e.g. Saturday · After Maghrib (6:45 PM)"
                      className="mt-1 h-9 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Location / Hall
                    </label>
                    <Input
                      value={location}
                      onChange={(ev) => setLocation(ev.target.value)}
                      placeholder="e.g. Main Sanctuary & Sisters Wing"
                      className="mt-1 h-9 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Speaker / Contact Info
                    </label>
                    <Input
                      value={speakerOrContact}
                      onChange={(ev) => setSpeakerOrContact(ev.target.value)}
                      placeholder="e.g. Imam Yusuf · +94 77 000 0000"
                      className="mt-1 h-9 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Scannable QR Link (Registration / Donation / Website)
                  </label>
                  <Input
                    value={qrUrl}
                    onChange={(ev) => setQrUrl(ev.target.value)}
                    placeholder="https://mosque.example.org/register"
                    className="mt-1 h-9 text-xs"
                  />
                </div>
              </div>

              {/* Per-Announcement Modification Options (Duration, Layout, Fit, Accent, Sound) */}
              <div className="rounded-2xl border border-border bg-surface/60 p-4 space-y-4">
                <p className="text-xs font-black uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Layers size={14} className="text-primary" />
                  Display Duration &amp; Visual Modification Options
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      On-Screen Duration (sec)
                    </label>
                    <Input
                      type="number"
                      min={5}
                      max={300}
                      value={durationSec}
                      onChange={(ev) => setDurationSec(Number(ev.target.value) || 20)}
                      className="mt-1 h-9 font-mono text-xs"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {DURATION_PRESETS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setDurationSec(s)}
                          className={cn(
                            "px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer",
                            durationSec === s
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-muted-foreground"
                          )}
                        >
                          {s}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Display Layout
                    </label>
                    <select
                      value={layout}
                      onChange={(ev) => setLayout(ev.target.value as AnnouncementLayout)}
                      className="mt-1 w-full h-9 rounded-xl border border-border bg-[var(--input-bg)] px-2.5 text-xs text-foreground"
                    >
                      <option value="split">Split (Media + Big Details)</option>
                      <option value="cinema">Cinema (Widescreen + Bottom Bar)</option>
                      <option value="card">Editorial Card (Centered)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Media Framing
                    </label>
                    <select
                      value={mediaFit}
                      onChange={(ev) => setMediaFit(ev.target.value as "contain" | "cover")}
                      className="mt-1 w-full h-9 rounded-xl border border-border bg-[var(--input-bg)] px-2.5 text-xs text-foreground"
                    >
                      <option value="contain">Contain (Full Image, No Crop)</option>
                      <option value="cover">Cover (Edge-to-Edge Fill)</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
                    Accent Color:
                  </span>
                  {ACCENT_OPTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAccentColor(a.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer",
                        accentColor === a.id
                          ? "border-primary bg-primary/12 text-foreground"
                          : "border-border bg-card text-muted-foreground"
                      )}
                    >
                      <span className={cn("h-2.5 w-2.5 rounded-full", a.dot)} />
                      {a.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <div className="flex items-center gap-2">
                    <YesNoToggle value={showDetails} onChange={setShowDetails} />
                    <span className="text-xs font-semibold text-foreground">Show Details Panel</span>
                  </div>
                  {annType === "VIDEO" && (
                    <>
                      <div className="flex items-center gap-2">
                        <YesNoToggle value={muted} onChange={setMuted} />
                        <span className="text-xs font-semibold text-foreground">Start Muted</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <YesNoToggle value={loop} onChange={setLoop} />
                        <span className="text-xs font-semibold text-foreground">Loop Video</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Active Schedule & Display Targets */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Schedule Start (Optional)
                  </label>
                  <Input
                    type="datetime-local"
                    className="mt-1"
                    value={startsAt}
                    onChange={(ev) => setStartsAt(ev.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Schedule End (Optional)
                  </label>
                  <Input
                    type="datetime-local"
                    className="mt-1"
                    value={endsAt}
                    onChange={(ev) => setEndsAt(ev.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6">
                <div className="flex items-center gap-2">
                  <YesNoToggle value={annEnabled} onChange={setAnnEnabled} />
                  <span className="text-sm text-foreground">Enabled</span>
                </div>
                <div className="flex items-center gap-2">
                  <YesNoToggle value={annMain} onChange={setAnnMain} />
                  <span className="text-sm text-foreground">Show on Main TV</span>
                </div>
                <div className="flex items-center gap-2">
                  <YesNoToggle value={annMobile} onChange={setAnnMobile} />
                  <span className="text-sm text-foreground">Show on Mobile</span>
                </div>
              </div>

              {apiError && (
                <p className="text-sm text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 p-2.5 rounded-xl">
                  {apiError}
                </p>
              )}

              <div className="flex gap-2">
                <Button type="submit" disabled={isBusy} className="gap-1.5">
                  <Save size={14} />
                  {editing ? "Save Modifications" : "Publish Announcement"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowForm(false);
                    setEditing(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>

            {/* Right 4 cols: Live TV Mini-Preview */}
            <div className="xl:col-span-4 space-y-3">
              <div className="rounded-2xl border border-amber-500/30 bg-[#05120d] text-[#f7f4ec] p-4 space-y-3 shadow-xl sticky top-4">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest">
                  <span className="text-amber-300 inline-flex items-center gap-1">
                    <Sparkles size={11} /> Live TV Preview
                  </span>
                  <span className="text-emerald-300">
                    {layout.toUpperCase()} · {durationSec}s
                  </span>
                </div>

                {/* Mini Media Box */}
                {annType === "VIDEO" && safePreviewVideo ? (
                  <div className="aspect-video rounded-xl overflow-hidden bg-black border border-white/15 relative">
                    {previewYoutube ? (
                      <iframe
                        src={previewYoutube}
                        title="Video preview"
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <video
                        src={safePreviewVideo}
                        poster={safePreviewImage || undefined}
                        muted
                        loop
                        autoPlay
                        playsInline
                        className={cn(
                          "w-full h-full",
                          mediaFit === "cover" ? "object-cover" : "object-contain"
                        )}
                      />
                    )}
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-black text-emerald-300">
                      VIDEO {muted ? "· MUTED" : "· AUDIO"}
                    </span>
                  </div>
                ) : annType === "IMAGE" && safePreviewImage ? (
                  <div className="aspect-video rounded-xl overflow-hidden bg-black/60 border border-white/15">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={safePreviewImage}
                      alt="Photo preview"
                      className={cn(
                        "w-full h-full",
                        mediaFit === "cover" ? "object-cover" : "object-contain"
                      )}
                    />
                  </div>
                ) : (
                  <div className="aspect-video rounded-xl border border-dashed border-white/15 bg-white/5 flex flex-col items-center justify-center gap-1.5 text-center p-4">
                    {annType === "VIDEO" ? (
                      <Film size={24} className="text-emerald-400" />
                    ) : annType === "IMAGE" ? (
                      <ImageIcon size={24} className="text-amber-300" />
                    ) : (
                      <Megaphone size={24} className="text-amber-300" />
                    )}
                    <span className="text-[11px] text-white/60">
                      {annType === "TEXT"
                        ? "Large Typography Editorial Card"
                        : `Upload or paste a ${annType.toLowerCase()} URL to preview`}
                    </span>
                  </div>
                )}

                {/* Mini Details Card */}
                {showDetails && (
                  <div className="space-y-2 pt-1">
                    <span className="inline-block rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-amber-300">
                      {category || "COMMUNITY NOTICE"}
                    </span>
                    <h4 className="text-base font-black leading-tight text-white">
                      {title.trim() || "Your Announcement Headline"}
                    </h4>
                    {subtitle.trim() && (
                      <p className="text-xs font-bold text-emerald-300">{subtitle}</p>
                    )}
                    <p className="text-xs text-white/75 line-clamp-3 leading-relaxed">
                      {content.trim() ||
                        "Clear message details appear in large high-contrast typography next to your photo or video."}
                    </p>
                    <div className="space-y-1 pt-1 text-[11px] text-white/80">
                      {dateLabel.trim() && (
                        <div className="flex items-center gap-1.5">
                          <Calendar size={11} className="text-amber-300 shrink-0" />
                          <span className="truncate">{dateLabel}</span>
                        </div>
                      )}
                      {location.trim() && (
                        <div className="flex items-center gap-1.5">
                          <MapPin size={11} className="text-emerald-300 shrink-0" />
                          <span className="truncate">{location}</span>
                        </div>
                      )}
                      {speakerOrContact.trim() && (
                        <div className="flex items-center gap-1.5">
                          <User size={11} className="text-sky-300 shrink-0" />
                          <span className="truncate">{speakerOrContact}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 4. Linear Queue Table */}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : !data?.length ? (
        <div className="sanctuary-card rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-bold text-foreground">No announcements configured yet</p>
          <p className="text-xs text-muted-foreground">
            Add a Photo Poster, Video Message, or Text Notice above to display it on your mosque TVs
            with automatic linear interval gaps.
          </p>
        </div>
      ) : (
        <div className="sanctuary-card rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface">
              <tr>
                <th className="px-3 py-3 w-10" />
                <th className="px-3 py-3 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Linear Order
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Media &amp; Clear Details
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Format &amp; Duration
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Status
                </th>
                <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((ann, idx) => {
                const isSelected = selectedIds.includes(ann.id);
                const d = (ann.details ?? {}) as AnnouncementDetails;
                return (
                  <tr
                    key={ann.id}
                    className={cn(
                      "border-t border-border hover:bg-muted/30",
                      isSelected && "bg-primary/6"
                    )}
                  >
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSelect(ann.id)}
                        aria-label={`Select ${ann.title}`}
                        className="text-muted-foreground hover:text-primary cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare size={16} className="text-primary" />
                        ) : (
                          <Square size={16} />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-mono font-bold text-muted-foreground w-5">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0 || reorderMutation.isPending}
                          onClick={() => moveRow(idx, -1)}
                          aria-label="Move up"
                          className="p-1 rounded-md border border-border bg-surface text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === data.length - 1 || reorderMutation.isPending}
                          onClick={() => moveRow(idx, 1)}
                          aria-label="Move down"
                          className="p-1 rounded-md border border-border bg-surface text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown size={12} />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {ann.type === "VIDEO" ? (
                          <div className="w-14 h-9 rounded-lg bg-[#091c15] border border-emerald-500/35 flex items-center justify-center shrink-0 relative overflow-hidden">
                            {ann.imageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={ann.imageUrl}
                                alt={ann.title}
                                className="absolute inset-0 w-full h-full object-cover opacity-55"
                              />
                            )}
                            <Film size={15} className="relative z-10 text-emerald-300" />
                          </div>
                        ) : ann.type === "IMAGE" && ann.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={ann.imageUrl}
                            alt={ann.title}
                            className="w-14 h-9 rounded-lg object-cover border border-border shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-9 rounded-lg bg-primary/10 border border-primary/25 flex items-center justify-center shrink-0">
                            <Type size={15} className="text-primary" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-foreground truncate max-w-xs">{ann.title}</p>
                          <p className="text-xs text-muted-foreground truncate max-w-xs">
                            {ann.subtitle || ann.content || "—"}
                          </p>
                          {(d.dateLabel || d.location) && (
                            <p className="text-[11px] text-primary/90 truncate max-w-xs mt-0.5">
                              {[d.dateLabel, d.location].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={cn(
                            "text-[11px] px-2.5 py-0.5 rounded-full font-bold",
                            ann.type === "VIDEO"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : ann.type === "IMAGE"
                                ? "bg-amber-500/15 text-[var(--islamic-gold)]"
                                : "bg-primary/12 text-primary"
                          )}
                        >
                          {ann.type} · {ann.durationSec ?? 30}s
                        </span>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                          Layout: {d.layout ?? (ann.type === "TEXT" ? "card" : "split")}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={inlineToggleMutation.isPending}
                        onClick={() =>
                          inlineToggleMutation.mutate({ annId: ann.id, enabled: !ann.enabled })
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer",
                          ann.enabled
                            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
                            : "bg-muted text-muted-foreground border-border"
                        )}
                      >
                        <Power size={11} />
                        {ann.enabled ? "Active" : "Paused"}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={playNowMutation.isPending}
                          onClick={() => playNowMutation.mutate(ann.id)}
                          title="Play Now on All Connected TVs via SSE"
                          className="p-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          <Radio className="h-3.5 w-3.5" />
                        </button>
                        {mosqueSlug && (
                          <a
                            href={`/mosques/${mosqueSlug}?simulate=announcement&annId=${ann.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Preview Full-Screen on Kiosk"
                            className="p-1.5 rounded-lg border border-border bg-surface text-foreground hover:bg-muted"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(ann)}
                          aria-label="Edit announcement"
                          className="p-1.5 rounded-lg border border-border bg-surface text-foreground hover:bg-muted cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm("Delete announcement?")) deleteMutation.mutate(ann.id);
                          }}
                          aria-label="Delete announcement"
                          className="p-1.5 rounded-lg border border-red-500/25 bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Flash Messages Ticker Tab ─────────────────────────────────────────────────

function FlashMessagesTab({ id }: { id: string }) {
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<FlashMessageItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [apiError, setApiError] = useState("");
  const [enabled, setEnabled] = useState(true);
  const qKey = ["flash-messages", id];

  const { data, isLoading } = useQuery({
    queryKey: qKey,
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/flash-messages`);
      return res.data.data as FlashMessageItem[];
    },
    enabled: !!accessToken,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<FmForm>({
    resolver: zodResolver(fmSchema),
    defaultValues: { enabled: true },
  });

  const createMutation = useMutation({
    mutationFn: async (body: { content: string; enabled: boolean }) => {
      await api.post(`/mosques/${id}/flash-messages`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      reset();
      setShowForm(false);
      setApiError("");
    },
    onError: (e: unknown) => setApiError(getErrMsg(e)),
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      fmId,
      body,
    }: {
      fmId: string;
      body: { content?: string; enabled?: boolean };
    }) => {
      await api.patch(`/mosques/${id}/flash-messages/${fmId}`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      reset();
      setEditing(null);
      setShowForm(false);
      setApiError("");
    },
    onError: (e: unknown) => setApiError(getErrMsg(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (fmId: string) => {
      await api.delete(`/mosques/${id}/flash-messages/${fmId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qKey }),
  });

  const openCreate = () => {
    reset({ content: "", enabled: true });
    setEnabled(true);
    setEditing(null);
    setShowForm(true);
    setApiError("");
  };

  const openEdit = (fm: FlashMessageItem) => {
    setEditing(fm);
    setEnabled(fm.enabled ?? true);
    reset({ content: fm.content, enabled: fm.enabled });
    setShowForm(true);
    setApiError("");
  };

  const onSubmit = (formData: FmForm) => {
    const body = { content: formData.content, enabled };
    if (editing) updateMutation.mutate({ fmId: editing.id, body });
    else createMutation.mutate(body);
  };

  const activeTickerText = (data ?? [])
    .filter((f) => f.enabled)
    .map((f) => f.content)
    .join("   ✦   ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Flash messages scroll continuously in the live 4K TV footer ticker.
        </p>
        <Button size="sm" onClick={openCreate}>
          + Add Flash Message
        </Button>
      </div>

      {activeTickerText && (
        <div className="rounded-2xl bg-[#071813] border border-amber-500/30 px-4 py-2.5 overflow-hidden">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 shrink-0">
              TV Ticker Preview
            </span>
            <p className="text-xs font-medium text-amber-100/90 truncate">{activeTickerText}</p>
          </div>
        </div>
      )}

      {showForm && (
        <div className="sanctuary-card rounded-2xl p-5 space-y-4">
          <h3 className="font-bold text-foreground">
            {editing ? "Edit Flash Message" : "New Flash Message"}
          </h3>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">
                Content <span className="text-red-500">*</span>
              </label>
              <textarea
                {...register("content")}
                rows={3}
                placeholder="Message text…"
                className="mt-1 w-full rounded-xl border border-border bg-[var(--input-bg)] px-3.5 py-2 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex items-center gap-3">
              <YesNoToggle value={enabled} onChange={setEnabled} />
              <span className="text-sm font-medium text-foreground">Enabled</span>
            </div>
            {apiError && (
              <p className="text-sm text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 p-2.5 rounded-xl">
                {apiError}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={isSubmitting}>
                Save
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground py-8 text-center">No flash messages yet.</p>
      ) : (
        <div className="space-y-3">
          {data.map((fm) => (
            <div
              key={fm.id}
              className={cn(
                "rounded-2xl p-4 flex items-start justify-between gap-4 border",
                fm.enabled
                  ? "bg-emerald-500/10 border-emerald-500/25"
                  : "bg-surface border-border"
              )}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{fm.content}</p>
                <div className="mt-2">
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({ fmId: fm.id, body: { enabled: !fm.enabled } })
                    }
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border cursor-pointer",
                      fm.enabled
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                        : "bg-muted text-muted-foreground border-border"
                    )}
                  >
                    <Power size={10} />
                    {fm.enabled ? "Active on TV" : "Paused"}
                  </button>
                </div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(fm)}
                  aria-label="Edit flash message"
                  className="p-1.5 rounded-lg border border-border bg-card text-foreground hover:bg-muted cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("Delete flash message?")) deleteMutation.mutate(fm.id);
                  }}
                  aria-label="Delete flash message"
                  className="p-1.5 rounded-lg border border-red-500/25 bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AnnouncementsPage({ params }: Props) {
  const { id } = use(params);
  const [activeTab, setActiveTab] = useState<"announcements" | "flash">("announcements");

  const { data: mosque } = useQuery({
    queryKey: ["mosque-name", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}`);
      return res.data.data as { name?: string; slug?: string };
    },
  });

  return (
    <div className="space-y-5 max-w-6xl pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/dashboard/mosques/${id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Hub
          </Link>
          <Lottie3DIcon name="megaphone" size={44} />
          <div>
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              {mosque?.name ?? "Sanctuary"} — Media Broadcasts
            </h1>
            <p className="text-xs text-muted-foreground">
              Show Photos, Videos &amp; Clear Announcements on TV with linear interval gaps
            </p>
          </div>
        </div>
      </div>

      <div className="flex border-b border-border gap-1">
        {(["announcements", "flash"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-4 py-2.5 text-sm font-bold border-b-2 transition-colors cursor-pointer",
              activeTab === tab
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab === "flash" ? "Flash Ticker Messages" : "Photo, Video & Text Announcements"}
          </button>
        ))}
      </div>

      {activeTab === "announcements" ? (
        <AnnouncementsTab id={id} mosqueSlug={mosque?.slug} />
      ) : (
        <FlashMessagesTab id={id} />
      )}
    </div>
  );
}
