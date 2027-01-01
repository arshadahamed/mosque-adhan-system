"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { X } from "lucide-react";
import {
  parseYouTubeEmbedUrl,
  resolveNoticeMedia,
  resolveSafeMediaUrl,
  type AnnouncementAccent,
  type AnnouncementLayout,
  type MediaAnnouncementItem,
  type NoticeMedia,
} from "@/lib/display-utils";
import { Digits } from "./kiosk-primitives";
import { u, ut } from "./kiosk-theme";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";

export interface MediaAnnouncementOverlayProps {
  item: MediaAnnouncementItem;
  /** Without internet YouTube cannot play, so the picture or text is shown instead. */
  offline: boolean;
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

const ACCENTS: Record<AnnouncementAccent, { color: string; onLight: string }> = {
  gold: { color: "#e8c677", onLight: "#7d5812" },
  emerald: { color: "#5fd6a4", onLight: "#0b6e4f" },
  sky: { color: "#7cc8f5", onLight: "#0b5f8f" },
  amber: { color: "#f6c24b", onLight: "#8a5406" },
  rose: { color: "#f79aa8", onLight: "#a52a41" },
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
  title,
  media,
  imageUrl,
  mediaFit,
  effectiveMuted,
  effectiveLoop,
  isLight,
  onFail,
}: {
  title: string;
  media: NoticeMedia;
  imageUrl: string;
  mediaFit: "contain" | "cover";
  effectiveMuted: boolean;
  effectiveLoop: boolean;
  isLight: boolean;
  /** The picture or video could not be loaded. */
  onFail: (url: string) => void;
}) {
  const fitClass = mediaFit === "cover" ? "object-cover" : "object-contain";

  if (media.kind === "youtube" || media.kind === "video") {
    const youtubeEmbed = parseYouTubeEmbedUrl(media.src, { muted: effectiveMuted, loop: effectiveLoop });
    return (
      <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black/90">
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
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="relative z-10 w-full h-full border-0"
          />
        ) : (
          <video
            key={media.src}
            src={media.src}
            poster={imageUrl || undefined}
            autoPlay
            playsInline
            muted={effectiveMuted}
            loop={effectiveLoop}
            onError={() => onFail(media.src)}
            className={`relative z-10 w-full h-full ${fitClass}`}
          />
        )}
      </div>
    );
  }

  if (media.kind === "image") {
    return (
      <div
        className="relative w-full h-full flex items-center justify-center overflow-hidden"
        style={{ background: isLight ? "rgba(15, 28, 22, 0.08)" : "rgba(0, 0, 0, 0.65)" }}
      >
        {/* Soft ambient blurred fill behind contained posters so there are never harsh black bars */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={media.src}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 pointer-events-none"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={media.src}
          alt={title}
          onError={() => onFail(media.src)}
          className={`relative z-10 w-full h-full ${fitClass} drop-shadow-2xl`}
        />
      </div>
    );
  }

  return null;
}

const TRY_AGAIN_MS = 5 * 60_000;

export function MediaAnnouncementOverlay({
  item,
  offline,
  mosqueName,
  logoUrl,
  slideIndex,
  totalSlides,
  secondsRemaining,
  durationSec,
  showPrayerMiniBar = true,
  showProgressBar = true,
  allowVideoSound = false,
  defaultLayout = "split",
  isLight = false,
  clockHM,
  clockAmPm,
  nextPrayerLabel,
  nextPrayerAdhan,
  nextPrayerCountdown,
  simulated = false,
  onDismiss,
}: MediaAnnouncementOverlayProps) {
  const details = item.details ?? {};
  const accentKey: AnnouncementAccent = details.accentColor ?? (item.type === "VIDEO" ? "emerald" : "gold");
  const { color: accentOnDark, onLight } = ACCENTS[accentKey] ?? ACCENTS.gold;
  const accent = isLight ? onLight : accentOnDark;

  const imageUrl = resolveSafeMediaUrl(item.imageUrl);
  const [failed, setFailed] = useState<string[]>([]);
  useEffect(() => {
    if (failed.length === 0) return;
    const timer = setTimeout(() => setFailed([]), TRY_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [failed]);
  const media = resolveNoticeMedia(item, { offline, failed });
  const qrUrl = resolveSafeMediaUrl(details.qrUrl);
  const hasMedia = media.kind !== "none";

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
  const safeDur = Math.max(1, durationSec);
  const elapsed = Math.max(0, safeDur - Math.max(0, secondsRemaining));
  const progressPct = Math.min(100, Math.max(0, (elapsed / safeDur) * 100));

  const bgStyle = isLight
    ? "radial-gradient(ellipse at 20% 0%, #fffdf8 0%, #f5efe2 56%, #e7decb 100%)"
    : "radial-gradient(ellipse at 20% 0%, #10402f 0%, #07170f 55%, #030806 100%)";
  const textPrimary = isLight ? "#10211a" : "#f7f3ea";
  const textSecondary = isLight ? "#32493f" : "rgba(247, 243, 234, 0.84)";
  const panelBg = isLight ? "rgba(11, 93, 67, 0.08)" : "rgba(255, 255, 255, 0.1)";

  const facts = [
    dateText && { label: "When", value: dateText },
    locationText && { label: "Where", value: locationText },
    contactText && { label: "Contact", value: contactText },
  ].filter(Boolean) as Array<{ label: string; value: string }>;

  const mediaStage = (
    <MediaStage
      title={item.title}
      media={media}
      imageUrl={imageUrl}
      mediaFit={mediaFit}
      effectiveMuted={effectiveMuted}
      effectiveLoop={effectiveLoop}
      isLight={isLight}
      onFail={(url) => setFailed((urls) => [...urls, url])}
    />
  );

  const factList = facts.length > 0 && (
    <dl className="flex flex-wrap" style={{ gap: `${u(1)} ${u(2.6)}` }}>
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt style={{ fontSize: ut(1.15), color: accent }}>{label}</dt>
          <dd className="font-semibold" style={{ fontSize: ut(1.7), lineHeight: 1.3 }}>{value}</dd>
        </div>
      ))}
    </dl>
  );

  const qrCode = qrUrl && (
    <div className="flex shrink-0 items-center" style={{ gap: u(1.1) }}>
      <div className="shrink-0 rounded-xl bg-white" style={{ padding: u(0.5), width: `max(84px, ${u(7.5)})` }}>
        <QRCodeSVG value={qrUrl} bgColor="#ffffff" fgColor="#061611" level="M" className="h-auto w-full" />
      </div>
      <span style={{ fontSize: ut(1.3), color: textSecondary }}>Scan for details</span>
    </div>
  );

  const heading = (size: number) => (
    <div>
      {details.category?.trim() && (
        <p className="font-medium" style={{ fontSize: ut(1.3), color: accent, marginBottom: u(0.5) }}>
          {details.category.trim()}
        </p>
      )}
      <h1 className="text-balance font-semibold" style={{ fontSize: `max(26px, ${u(size)})`, lineHeight: 1.12 }}>
        {item.title}
      </h1>
      {item.subtitle && (
        <p className="font-medium" style={{ color: accent, fontSize: ut(size * 0.48), lineHeight: 1.35, marginTop: u(0.7) }}>
          {item.subtitle}
        </p>
      )}
    </div>
  );

  const body = (size: number, clamp = "") =>
    item.content && (
      <p className={`whitespace-pre-line ${clamp}`} style={{ color: textSecondary, fontSize: `max(16px, ${u(size)})`, lineHeight: 1.5 }}>
        {item.content}
      </p>
    );

  return (
    <div
      style={{ background: bgStyle, color: textPrimary }}
      className="kiosk-root kiosk-notice kiosk-enter fixed inset-0 z-[175] flex select-none flex-col overflow-hidden"
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isLight ? "geometric-pattern opacity-50" : "geometric-pattern-dark opacity-60"
        }`}
      />

      {simulated && (
        <div className="fixed left-1/2 top-5 z-[260] -translate-x-1/2 rounded-full bg-amber-300 px-5 py-2 text-sm font-semibold text-black">
          Preview: announcement
        </div>
      )}

      {/* The clock and next prayer stay in view while a notice is up. */}
      <header
        className="relative z-20 flex shrink-0 items-center justify-between"
        style={{ padding: `${u(1.4)} ${u(2.4)}`, gap: u(2) }}
      >
        <div className="flex min-w-0 items-center" style={{ gap: u(1) }}>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="shrink-0 rounded-xl object-contain" style={{ width: u(3.8), height: u(3.8) }} />
          ) : (
            <Lottie3DIcon name="mosque" play="still" size={u(4.4)} />
          )}
          <p className="truncate font-semibold" style={{ fontSize: ut(1.8) }}>{mosqueName}</p>
        </div>

        <div className="flex shrink-0 items-center" style={{ gap: u(2.4) }}>
          {showPrayerMiniBar && nextPrayerLabel && (
            <p className="hidden text-right md:block" style={{ fontSize: ut(1.3), color: textSecondary, lineHeight: 1.35 }}>
              {nextPrayerLabel.charAt(0) + nextPrayerLabel.slice(1).toLowerCase()} {nextPrayerAdhan}
              {nextPrayerCountdown && (
                <span className="block font-semibold" style={{ color: accent, fontSize: ut(1.7) }}>
                  in <Digits>{nextPrayerCountdown}</Digits>
                </span>
              )}
            </p>
          )}
          {showPrayerMiniBar && (
            <p className="flex items-baseline font-semibold leading-none" style={{ fontSize: `max(28px, ${u(3.8)})`, gap: u(0.5) }}>
              <Digits>{clockHM}</Digits>
              {clockAmPm && <span style={{ fontSize: ut(1.4), color: textSecondary }}>{clockAmPm}</span>}
            </p>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Back to prayer times"
              title="Back to prayer times"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100"
              style={{ background: panelBg }}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </header>

      <main className="relative z-10 flex min-h-0 flex-1 flex-col" style={{ padding: `0 ${u(2.4)} ${u(2)}` }}>
        {layout === "split" && hasMedia && showDetailsPanel && (
          <div className="grid min-h-0 flex-1 grid-cols-1 content-center overflow-y-auto tv:landscape:content-stretch tv:landscape:grid-cols-12" style={{ gap: u(3) }}>
            <div className="min-h-[260px] overflow-hidden tv:landscape:col-span-7" style={{ borderRadius: u(1.6) }}>
              {mediaStage}
            </div>
            <div className="flex min-h-0 flex-col justify-center overflow-y-auto tv:landscape:col-span-5" style={{ gap: u(1.8) }}>
              {heading(3.6)}
              {body(1.6)}
              {factList}
              {qrCode}
            </div>
          </div>
        )}

        {((layout === "cinema" && hasMedia) || (hasMedia && !showDetailsPanel)) && (
          <div className="flex min-h-0 flex-1 flex-col" style={{ gap: u(1.4) }}>
            <div className="min-h-0 flex-1 overflow-hidden" style={{ borderRadius: u(1.6) }}>
              {mediaStage}
            </div>
            {showDetailsPanel && (
              <div className="flex shrink-0 flex-wrap items-center justify-between tv:landscape:flex-nowrap" style={{ gap: u(3) }}>
                <div className="min-w-0 flex-1">
                  {heading(2.5)}
                  {body(1.35, "line-clamp-2")}
                </div>
                {factList}
                {qrCode}
              </div>
            )}
          </div>
        )}

        {layout === "card" &&
          (hasMedia ? (
            <div className="grid min-h-0 flex-1 grid-cols-1 content-center items-center overflow-y-auto tv:landscape:content-stretch tv:landscape:grid-cols-12" style={{ gap: u(4), padding: `0 ${u(5)}` }}>
              <div className="max-h-[50vh] min-h-[300px] w-full overflow-hidden tv:landscape:h-full tv:landscape:max-h-full tv:landscape:col-span-5" style={{ borderRadius: u(1.6) }}>
                {mediaStage}
              </div>
              <div className="flex flex-col tv:landscape:col-span-7" style={{ gap: u(1.8) }}>
                {heading(4)}
                {body(1.7)}
                {factList}
                {qrCode}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto text-center" style={{ gap: u(1.8), maxWidth: u(72) }}>
              <Lottie3DIcon name={item.type === "VIDEO" ? "media-reel" : "megaphone"} size={u(10)} />
              {heading(5)}
              {body(2.1)}
              {factList}
              {qrCode}
            </div>
          ))}
      </main>

      {showProgressBar && (
        <div
          role="progressbar"
          aria-label="Time until prayer times return"
          aria-valuenow={Math.round(progressPct)}
          className="relative z-20 h-1 w-full shrink-0"
          style={{ background: isLight ? "rgba(16,33,26,0.12)" : "rgba(255,255,255,0.12)" }}
        >
          <div
            className="h-full w-full origin-left transition-transform duration-1000 ease-linear"
            style={{ background: accent, transform: `scaleX(${progressPct / 100})` }}
          />
        </div>
      )}
      {totalSlides > 1 && <span className="sr-only">Notice {slideIndex + 1} of {totalSlides}</span>}
    </div>
  );
}
