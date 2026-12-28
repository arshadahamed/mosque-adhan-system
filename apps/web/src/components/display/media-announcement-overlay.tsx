"use client";

import { QRCodeSVG } from "qrcode.react";
import {
  Calendar,
  Clock,
  Film,
  Image as ImageIcon,
  MapPin,
  Megaphone,
  Radio,
  Sparkles,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  formatDurationShort,
  parseYouTubeEmbedUrl,
  resolveSafeMediaUrl,
  type AnnouncementAccent,
  type AnnouncementLayout,
  type MediaAnnouncementItem,
} from "@/lib/display-utils";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";

export interface MediaAnnouncementOverlayProps {
  item: MediaAnnouncementItem;
  mosqueName: string;
  logoUrl?: string | null;
  slideIndex: number;
  totalSlides: number;
  secondsRemaining: number;
  durationSec: number;
  intervalGapSec: number;
  showPrayerMiniBar?: boolean;
  showProgressBar?: boolean;
  allowVideoSound?: boolean;
  defaultLayout?: AnnouncementLayout;
  isLight?: boolean;
  clockHM: string;
  clockSecs: string;
  clockAmPm: string;
  nextPrayerLabel?: string;
  nextPrayerAdhan?: string;
  nextPrayerCountdown?: string;
  simulated?: boolean;
  onDismiss?: () => void;
}

const CLOCK = "var(--font-bebas), 'Bebas Neue', Impact, sans-serif";
const MONO = "var(--font-orbitron), 'Courier New', monospace";

const ACCENT_STYLES: Record<
  AnnouncementAccent,
  { color: string; bg: string; border: string; glow: string }
> = {
  gold: {
    color: "#e8c468",
    bg: "rgba(232, 196, 104, 0.16)",
    border: "rgba(232, 196, 104, 0.45)",
    glow: "rgba(232, 196, 104, 0.25)",
  },
  emerald: {
    color: "#34d399",
    bg: "rgba(52, 211, 153, 0.16)",
    border: "rgba(52, 211, 153, 0.45)",
    glow: "rgba(16, 185, 129, 0.26)",
  },
  sky: {
    color: "#38bdf8",
    bg: "rgba(56, 189, 248, 0.16)",
    border: "rgba(56, 189, 248, 0.45)",
    glow: "rgba(56, 189, 248, 0.24)",
  },
  amber: {
    color: "#fbbf24",
    bg: "rgba(251, 191, 36, 0.16)",
    border: "rgba(251, 191, 36, 0.45)",
    glow: "rgba(245, 158, 11, 0.26)",
  },
  rose: {
    color: "#fb7185",
    bg: "rgba(251, 113, 133, 0.16)",
    border: "rgba(251, 113, 133, 0.45)",
    glow: "rgba(244, 63, 94, 0.24)",
  },
};

function formatDateRange(startsAt?: string | null, endsAt?: string | null): string | null {
  if (!startsAt && !endsAt) return null;
  try {
    const fmt = (iso: string) =>
      new Date(iso).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
    if (startsAt && endsAt) {
      const s = fmt(startsAt);
      const e = fmt(endsAt);
      return s === e ? s : `${s} – ${e}`;
    }
    return startsAt ? `Starts ${fmt(startsAt)}` : `Until ${fmt(endsAt!)}`;
  } catch {
    return null;
  }
}

function MediaStage({
  item,
  videoUrl,
  imageUrl,
  mediaFit,
  effectiveMuted,
  effectiveLoop,
  accentColor,
  isLight,
}: {
  item: MediaAnnouncementItem;
  videoUrl: string;
  imageUrl: string;
  mediaFit: "contain" | "cover";
  effectiveMuted: boolean;
  effectiveLoop: boolean;
  accentColor: string;
  isLight: boolean;
}) {
  const youtubeEmbed =
    item.type === "VIDEO"
      ? parseYouTubeEmbedUrl(videoUrl, { muted: effectiveMuted, loop: effectiveLoop })
      : null;

  const fitClass = mediaFit === "cover" ? "object-cover" : "object-contain";

  if (item.type === "VIDEO" && videoUrl) {
    return (
      <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-3xl bg-black/90">
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-30 pointer-events-none"
          />
        )}

        {youtubeEmbed ? (
          <iframe
            key={youtubeEmbed}
            src={youtubeEmbed}
            title={item.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="relative z-10 w-full h-full border-0"
          />
        ) : (
          <video
            key={videoUrl}
            src={videoUrl}
            poster={imageUrl || undefined}
            autoPlay
            playsInline
            muted={effectiveMuted}
            loop={effectiveLoop}
            className={`relative z-10 w-full h-full ${fitClass}`}
          />
        )}

        <div className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/70 px-3 py-1 text-[11px] font-bold tracking-wider uppercase text-white backdrop-blur-md">
          {effectiveMuted ? (
            <>
              <VolumeX className="h-3.5 w-3.5 text-amber-300" /> Video · Muted
            </>
          ) : (
            <>
              <Volume2 className="h-3.5 w-3.5 text-emerald-400" /> Video · Audio On
            </>
          )}
        </div>
      </div>
    );
  }

  if (imageUrl) {
    return (
      <div
        className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-3xl"
        style={{ background: isLight ? "rgba(15, 28, 22, 0.08)" : "rgba(0, 0, 0, 0.65)" }}
      >
        {/* Soft ambient blurred fill behind contained posters so there are never harsh black bars */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 pointer-events-none"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={item.title}
          className={`relative z-10 w-full h-full ${fitClass} drop-shadow-2xl`}
        />
        <div
          className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wider uppercase backdrop-blur-md"
          style={{
            borderColor: `${accentColor}66`,
            background: "rgba(4, 12, 9, 0.72)",
            color: "#ffffff",
          }}
        >
          <ImageIcon className="h-3.5 w-3.5" style={{ color: accentColor }} />
          HD Photo Notice
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center gap-4 rounded-3xl p-8 text-center"
      style={{
        background: isLight
          ? "linear-gradient(135deg, rgba(11,110,79,0.10), rgba(180,128,30,0.12))"
          : "linear-gradient(135deg, rgba(16,185,129,0.14), rgba(232,196,104,0.10))",
      }}
    >
      <Lottie3DIcon name={item.type === "VIDEO" ? "media-reel" : "lantern"} size={120} />
      <p className="text-sm font-bold tracking-[0.25em] uppercase opacity-75">
        Sanctuary Message Board
      </p>
    </div>
  );
}

export function MediaAnnouncementOverlay({
  item,
  mosqueName,
  logoUrl,
  slideIndex,
  totalSlides,
  secondsRemaining,
  durationSec,
  intervalGapSec,
  showPrayerMiniBar = true,
  showProgressBar = true,
  allowVideoSound = false,
  defaultLayout = "split",
  isLight = false,
  clockHM,
  clockSecs,
  clockAmPm,
  nextPrayerLabel,
  nextPrayerAdhan,
  nextPrayerCountdown,
  simulated = false,
  onDismiss,
}: MediaAnnouncementOverlayProps) {
  const details = item.details ?? {};
  const accentKey: AnnouncementAccent = details.accentColor ?? (item.type === "VIDEO" ? "emerald" : "gold");
  const accent = ACCENT_STYLES[accentKey] ?? ACCENT_STYLES.gold;

  const imageUrl = resolveSafeMediaUrl(item.imageUrl);
  const videoUrl = resolveSafeMediaUrl(item.videoUrl);
  const qrUrl = resolveSafeMediaUrl(details.qrUrl);
  const hasMedia = (item.type === "VIDEO" && Boolean(videoUrl)) || (item.type === "IMAGE" && Boolean(imageUrl));

  const layout: AnnouncementLayout = !hasMedia
    ? "card"
    : details.layout ?? defaultLayout ?? "split";
  const mediaFit: "contain" | "cover" = details.mediaFit ?? "contain";
  const showDetailsPanel = details.showDetails !== false || !hasMedia;
  const effectiveMuted = !allowVideoSound || details.muted !== false;
  const effectiveLoop = details.loop !== false;

  const dateText = details.dateLabel?.trim() || formatDateRange(item.startsAt, item.endsAt);
  const locationText = details.location?.trim() || null;
  const contactText = details.speakerOrContact?.trim() || null;
  const categoryText =
    details.category?.trim() ||
    (item.type === "VIDEO"
      ? "VIDEO MESSAGE"
      : item.type === "IMAGE"
        ? "PHOTO ANNOUNCEMENT"
        : "SANCTUARY NOTICE");

  const safeDur = Math.max(1, durationSec);
  const elapsed = Math.max(0, safeDur - Math.max(0, secondsRemaining));
  const progressPct = Math.min(100, Math.max(0, (elapsed / safeDur) * 100));

  const bgStyle = isLight
    ? "radial-gradient(ellipse at 20% 10%, #fffdf8 0%, #f5efe2 56%, #e7decb 100%)"
    : `radial-gradient(ellipse at 18% 12%, ${accent.glow} 0%, #05110d 55%, #020605 100%)`;

  const textPrimary = isLight ? "#10211a" : "#f7f4ec";
  const textSecondary = isLight ? "#32493f" : "rgba(247, 244, 236, 0.84)";
  const textMuted = isLight ? "#5e7268" : "rgba(247, 244, 236, 0.58)";
  const cardBg = isLight ? "rgba(255, 253, 248, 0.90)" : "rgba(7, 21, 16, 0.82)";
  const subCardBg = isLight ? "rgba(11, 93, 67, 0.06)" : "rgba(255, 255, 255, 0.055)";
  const borderCol = isLight ? "rgba(168, 121, 32, 0.26)" : accent.border;

  const infoChips = [
    dateText && { icon: Calendar, label: "DATE & TIME", value: dateText },
    locationText && { icon: MapPin, label: "LOCATION", value: locationText },
    contactText && { icon: User, label: "SPEAKER / CONTACT", value: contactText },
  ].filter(Boolean) as Array<{ icon: React.ElementType; label: string; value: string }>;

  const MediaIcon = item.type === "VIDEO" ? Film : item.type === "IMAGE" ? ImageIcon : Megaphone;

  return (
    <div
      style={{ background: bgStyle, color: textPrimary }}
      className="fixed inset-0 z-[175] flex flex-col overflow-hidden select-none"
    >
      {/* Subtle Architectural Lattice */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          isLight ? "geometric-pattern opacity-35" : "geometric-pattern-dark opacity-45"
        }`}
      />

      {simulated && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[260] inline-flex items-center gap-2 rounded-full border border-amber-400/60 bg-black/80 px-4 py-1 text-[11px] font-black tracking-[0.2em] uppercase text-amber-300 backdrop-blur-md shadow-xl">
          <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
          ANNOUNCEMENT SHOWCASE PREVIEW · {item.type}
        </div>
      )}

      {/* ═══ TOP PRAYER-SAFE TELEMETRY BAR ════════════════════════════════════ */}
      <header
        className="relative z-20 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 px-4 lg:px-[1.8vw] py-2.5 lg:py-[1vh] border-b backdrop-blur-xl shrink-0"
        style={{
          borderColor: borderCol,
          background: isLight ? "rgba(255, 252, 245, 0.90)" : "rgba(4, 13, 10, 0.80)",
        }}
      >
        {/* Left: Mosque + Media Category + Queue Position */}
        <div className="flex items-center gap-3 min-w-0">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={mosqueName}
              className="h-9 w-9 lg:h-[4.2vh] lg:w-[4.2vh] rounded-xl object-contain bg-white/10 p-1 border border-white/15 shrink-0"
            />
          ) : (
            <Lottie3DIcon name={item.type === "VIDEO" ? "media-reel" : "mosque"} size={40} pedestal={false} />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[10px] lg:text-[0.72vw] font-black tracking-[0.2em] uppercase"
                style={{ borderColor: accent.border, background: accent.bg, color: accent.color }}
              >
                <MediaIcon className="h-3 w-3" />
                {categoryText}
              </span>
              {totalSlides > 0 && (
                <span
                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] lg:text-[0.68vw] font-bold tracking-[0.16em] uppercase"
                  style={{ borderColor: borderCol, background: subCardBg, color: textSecondary }}
                >
                  NOTICE {slideIndex + 1} / {totalSlides}
                </span>
              )}
            </div>
            <p className="text-xs lg:text-[0.95vw] font-bold truncate mt-0.5" style={{ color: textMuted }}>
              {mosqueName}
            </p>
          </div>
        </div>

        {/* Right: Pinned Live Clock + Next Prayer Safety Pill + Remaining Seconds */}
        <div className="flex items-center gap-2.5 lg:gap-[1vw] shrink-0">
          {showPrayerMiniBar && nextPrayerLabel && (
            <div
              className="hidden md:flex items-center gap-2.5 rounded-2xl border px-3.5 py-1.5"
              style={{ borderColor: borderCol, background: subCardBg }}
            >
              <Clock className="h-4 w-4 shrink-0" style={{ color: accent.color }} />
              <div className="leading-tight">
                <div className="text-[9px] lg:text-[0.6vw] font-black tracking-[0.2em] uppercase" style={{ color: textMuted }}>
                  NEXT · {nextPrayerLabel} {nextPrayerAdhan ? `(${nextPrayerAdhan})` : ""}
                </div>
                {nextPrayerCountdown && (
                  <div
                    className="text-lg lg:text-[1.45vw] leading-none tabular-nums"
                    style={{ fontFamily: CLOCK, color: accent.color }}
                  >
                    IN {nextPrayerCountdown}
                  </div>
                )}
              </div>
            </div>
          )}

          {showPrayerMiniBar && (
            <div
              className="flex items-baseline gap-1 rounded-2xl border px-3.5 py-1.5"
              style={{ borderColor: borderCol, background: subCardBg }}
            >
              <span
                className="text-2xl lg:text-[2.1vw] leading-none tabular-nums"
                style={{ fontFamily: CLOCK }}
              >
                {clockHM}
              </span>
              <span
                className="text-sm lg:text-[1.1vw] leading-none tabular-nums opacity-75"
                style={{ fontFamily: CLOCK, color: accent.color }}
              >
                :{clockSecs}
              </span>
              {clockAmPm && (
                <span className="text-[10px] lg:text-[0.75vw] font-black ml-0.5" style={{ color: textMuted }}>
                  {clockAmPm}
                </span>
              )}
            </div>
          )}

          <div
            className="flex items-center gap-1.5 rounded-2xl border px-3 py-1.5"
            style={{ borderColor: accent.border, background: accent.bg }}
          >
            <span className="text-lg lg:text-[1.5vw] leading-none tabular-nums font-bold" style={{ fontFamily: CLOCK, color: accent.color }}>
              {Math.max(0, Math.ceil(secondsRemaining))}s
            </span>
          </div>

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              title="Return to Prayer Board"
              className="flex h-9 w-9 items-center justify-center rounded-xl border opacity-55 hover:opacity-100 transition-opacity cursor-pointer"
              style={{ borderColor: borderCol, background: subCardBg }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* ═══ MAIN SHOWCASE STAGE (3 ADMIN-MODIFIABLE LAYOUTS) ═════════════════ */}
      <main className="relative z-10 flex-1 min-h-0 p-4 lg:p-[1.8vw] flex flex-col">
        {/* 1. SPLIT LAYOUT: Side-by-side Media (7 cols) + Ultra-Clear Details Panel (5 cols) */}
        {layout === "split" && hasMedia && showDetailsPanel && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-[1.6vw]">
            <div
              className="lg:col-span-7 min-h-[260px] rounded-3xl border overflow-hidden shadow-2xl"
              style={{ borderColor: borderCol }}
            >
              <MediaStage
                item={item}
                videoUrl={videoUrl}
                imageUrl={imageUrl}
                mediaFit={mediaFit}
                effectiveMuted={effectiveMuted}
                effectiveLoop={effectiveLoop}
                accentColor={accent.color}
                isLight={isLight}
              />
            </div>

            <div
              className="lg:col-span-5 rounded-3xl border p-6 lg:p-[2.2vw] flex flex-col justify-between gap-4 overflow-y-auto shadow-2xl backdrop-blur-xl"
              style={{ background: cardBg, borderColor: borderCol }}
            >
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="h-1.5 w-20 rounded-full" style={{ background: accent.color }} />
                  <h1
                    className="font-black leading-[1.08] tracking-tight"
                    style={{ fontSize: "clamp(26px, 2.8vw, 56px)" }}
                  >
                    {item.title}
                  </h1>
                  {item.subtitle && (
                    <p
                      className="font-bold leading-snug"
                      style={{ color: accent.color, fontSize: "clamp(16px, 1.45vw, 28px)" }}
                    >
                      {item.subtitle}
                    </p>
                  )}
                </div>

                {item.content && (
                  <p
                    className="whitespace-pre-line leading-relaxed font-medium"
                    style={{ color: textSecondary, fontSize: "clamp(15px, 1.35vw, 26px)" }}
                  >
                    {item.content}
                  </p>
                )}

                {infoChips.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 pt-2">
                    {infoChips.map(({ icon: Icon, label, value }) => (
                      <div
                        key={label}
                        className="flex items-center gap-3 rounded-2xl border px-4 py-3"
                        style={{ borderColor: borderCol, background: subCardBg }}
                      >
                        <div
                          className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0"
                          style={{ background: accent.bg, color: accent.color }}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div
                            className="text-[10px] lg:text-[0.68vw] font-black tracking-[0.22em] uppercase"
                            style={{ color: accent.color }}
                          >
                            {label}
                          </div>
                          <div className="text-sm lg:text-[1.15vw] font-bold leading-snug">
                            {value}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {qrUrl && (
                <div
                  className="flex items-center gap-4 rounded-2xl border p-3.5 mt-auto"
                  style={{ borderColor: accent.border, background: subCardBg }}
                >
                  <div className="rounded-xl bg-white p-2 shrink-0 shadow-sm">
                    <QRCodeSVG value={qrUrl} size={74} bgColor="#ffffff" fgColor="#061611" level="M" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className="text-xs lg:text-[0.82vw] font-black tracking-[0.2em] uppercase"
                      style={{ color: accent.color }}
                    >
                      SCAN FOR MORE DETAILS
                    </p>
                    <p className="text-xs lg:text-[0.9vw] mt-0.5 truncate" style={{ color: textSecondary }}>
                      {qrUrl}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. CINEMA WIDESCREEN LAYOUT (or Pure Media when showDetails=false) */}
        {((layout === "cinema" && hasMedia) || (hasMedia && !showDetailsPanel)) && (
          <div className="relative flex-1 min-h-0 flex flex-col gap-3">
            <div
              className="flex-1 min-h-0 rounded-3xl border overflow-hidden shadow-2xl"
              style={{ borderColor: borderCol }}
            >
              <MediaStage
                item={item}
                videoUrl={videoUrl}
                imageUrl={imageUrl}
                mediaFit={mediaFit}
                effectiveMuted={effectiveMuted}
                effectiveLoop={effectiveLoop}
                accentColor={accent.color}
                isLight={isLight}
              />
            </div>

            {showDetailsPanel && (
              <div
                className="rounded-3xl border px-6 lg:px-[2vw] py-4 flex flex-wrap lg:flex-nowrap items-center justify-between gap-4 backdrop-blur-xl shadow-2xl shrink-0"
                style={{ background: cardBg, borderColor: borderCol }}
              >
                <div className="flex-1 min-w-[260px] space-y-1">
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <h1
                      className="font-black leading-tight"
                      style={{ fontSize: "clamp(22px, 2.2vw, 44px)" }}
                    >
                      {item.title}
                    </h1>
                    {item.subtitle && (
                      <span
                        className="font-bold"
                        style={{ color: accent.color, fontSize: "clamp(14px, 1.25vw, 24px)" }}
                      >
                        · {item.subtitle}
                      </span>
                    )}
                  </div>
                  {item.content && (
                    <p
                      className="line-clamp-2 font-medium leading-snug"
                      style={{ color: textSecondary, fontSize: "clamp(14px, 1.15vw, 22px)" }}
                    >
                      {item.content}
                    </p>
                  )}
                </div>

                {infoChips.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {infoChips.map(({ icon: Icon, label, value }) => (
                      <div
                        key={label}
                        className="flex items-center gap-2 rounded-2xl border px-3.5 py-2"
                        style={{ borderColor: borderCol, background: subCardBg }}
                      >
                        <Icon className="h-4 w-4 shrink-0" style={{ color: accent.color }} />
                        <div className="leading-tight">
                          <div className="text-[9px] font-black tracking-[0.18em] uppercase" style={{ color: accent.color }}>
                            {label}
                          </div>
                          <div className="text-xs lg:text-[0.95vw] font-bold">{value}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {qrUrl && (
                  <div className="rounded-xl bg-white p-1.5 shrink-0 shadow-sm">
                    <QRCodeSVG value={qrUrl} size={62} bgColor="#ffffff" fgColor="#061611" level="M" />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. EDITORIAL CARD LAYOUT (Default for Text Messages or Portrait Posters) */}
        {layout === "card" && (
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <div
              className="w-full max-w-6xl max-h-full rounded-3xl border p-6 lg:p-[2.6vw] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center overflow-y-auto shadow-2xl backdrop-blur-xl"
              style={{ background: cardBg, borderColor: borderCol }}
            >
              {hasMedia ? (
                <div
                  className="lg:col-span-5 aspect-[4/5] max-h-[64vh] w-full rounded-2xl border overflow-hidden"
                  style={{ borderColor: borderCol }}
                >
                  <MediaStage
                    item={item}
                    videoUrl={videoUrl}
                    imageUrl={imageUrl}
                    mediaFit={mediaFit}
                    effectiveMuted={effectiveMuted}
                    effectiveLoop={effectiveLoop}
                    accentColor={accent.color}
                    isLight={isLight}
                  />
                </div>
              ) : (
                <div className="lg:col-span-12 flex justify-center -mb-2">
                  <Lottie3DIcon name={item.type === "TEXT" ? "lantern" : "media-reel"} size={104} />
                </div>
              )}

              <div
                className={
                  hasMedia
                    ? "lg:col-span-7 space-y-5"
                    : "lg:col-span-12 text-center max-w-4xl mx-auto space-y-5"
                }
              >
                <div className="space-y-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1 text-xs font-black tracking-[0.26em] uppercase"
                    style={{ borderColor: accent.border, background: accent.bg, color: accent.color, fontFamily: MONO }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {categoryText}
                  </span>
                  <h1
                    className="font-black leading-[1.08] tracking-tight"
                    style={{ fontSize: "clamp(30px, 3.6vw, 68px)" }}
                  >
                    {item.title}
                  </h1>
                  {item.subtitle && (
                    <p
                      className="font-bold"
                      style={{ color: accent.color, fontSize: "clamp(17px, 1.6vw, 32px)" }}
                    >
                      {item.subtitle}
                    </p>
                  )}
                </div>

                {item.content && (
                  <p
                    className="whitespace-pre-line leading-relaxed font-medium"
                    style={{ color: textSecondary, fontSize: "clamp(17px, 1.55vw, 30px)" }}
                  >
                    {item.content}
                  </p>
                )}

                {infoChips.length > 0 && (
                  <div
                    className={`flex flex-wrap gap-3 pt-1 ${
                      hasMedia ? "justify-start" : "justify-center"
                    }`}
                  >
                    {infoChips.map(({ icon: Icon, label, value }) => (
                      <div
                        key={label}
                        className="flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-left"
                        style={{ borderColor: borderCol, background: subCardBg }}
                      >
                        <Icon className="h-4 w-4 shrink-0" style={{ color: accent.color }} />
                        <div>
                          <div className="text-[10px] font-black tracking-[0.2em] uppercase" style={{ color: accent.color }}>
                            {label}
                          </div>
                          <div className="text-sm lg:text-[1.1vw] font-bold">{value}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {qrUrl && (
                  <div
                    className={`inline-flex items-center gap-3.5 rounded-2xl border p-3 text-left ${
                      hasMedia ? "" : "mx-auto"
                    }`}
                    style={{ borderColor: accent.border, background: subCardBg }}
                  >
                    <div className="rounded-xl bg-white p-1.5 shrink-0">
                      <QRCodeSVG value={qrUrl} size={64} bgColor="#ffffff" fgColor="#061611" level="M" />
                    </div>
                    <div>
                      <p className="text-xs font-black tracking-[0.2em] uppercase" style={{ color: accent.color }}>
                        SCAN QR CODE
                      </p>
                      <p className="text-xs truncate max-w-[260px]" style={{ color: textSecondary }}>
                        {qrUrl}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ═══ BOTTOM LINEAR INTERVAL PROGRESS FOOTER ═══════════════════════════ */}
      {showProgressBar && (
        <footer
          className="relative z-20 px-4 lg:px-[1.8vw] py-2.5 border-t backdrop-blur-xl shrink-0 space-y-1.5"
          style={{
            borderColor: borderCol,
            background: isLight ? "rgba(250, 245, 234, 0.94)" : "rgba(4, 11, 8, 0.92)",
          }}
        >
          <div className="flex items-center justify-between text-[11px] lg:text-[0.78vw] font-bold">
            <span style={{ color: textSecondary }}>
              Returning to Live Prayer Times in{" "}
              <strong style={{ color: accent.color }}>{Math.max(0, Math.ceil(secondsRemaining))}s</strong>
            </span>
            <span style={{ color: textMuted }}>
              {intervalGapSec > 0
                ? `Linear Interval Gap: ${formatDurationShort(intervalGapSec)} between notices`
                : "Continuous Linear Rotation"}
            </span>
          </div>
          <div
            className="h-2 w-full rounded-full overflow-hidden"
            style={{ background: isLight ? "rgba(16,33,26,0.12)" : "rgba(255,255,255,0.12)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-1000 ease-linear"
              style={{
                width: `${progressPct}%`,
                background: `linear-gradient(90deg, ${accent.color}, #34d399)`,
              }}
            />
          </div>
        </footer>
      )}
    </div>
  );
}
