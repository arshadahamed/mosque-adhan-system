"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Clock,
  MapPin,
  Megaphone,
  Smartphone,
  Tv,
  User,
  Video,
  Wifi,
} from "lucide-react";
import {
  parseYouTubeEmbedUrl,
  resolveSafeMediaUrl,
  type MediaAnnouncementItem,
} from "@/lib/display-utils";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface EventItem {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  startsAt: string;
  location?: string | null;
  imageUrl?: string | null;
}

interface MessagesWidget {
  mosque: {
    id: string;
    slug: string;
    name: string;
    city?: string;
    countryCode?: string;
    logoUrl?: string | null;
  };
  flashMessages?: Array<{ content: string }>;
  announcements?: MediaAnnouncementItem[];
  mobileAnnouncements?: MediaAnnouncementItem[];
  upcomingEvents?: EventItem[];
}

interface Props {
  mosque: {
    id: string;
    slug: string;
    name: string;
    city?: string;
    countryCode?: string;
    logoUrl?: string | null;
  };
  widget: MessagesWidget | null;
}

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

export function MosqueMessagesClient({ mosque, widget: initial }: Props) {
  const [widget, setWidget] = useState<MessagesWidget | null>(initial);
  const [sseLive, setSseLive] = useState(false);

  useEffect(() => {
    const refresh = async () => {
      try {
        const res = await fetch(`${API}/mosques/${mosque.id}/widget`);
        if (res.ok) {
          const json = await res.json();
          setWidget(json.data as MessagesWidget);
        }
      } catch {
        // silent
      }
    };

    const source = new EventSource(`${API}/mosques/${mosque.id}/stream`);
    source.onopen = () => setSseLive(true);
    source.onerror = () => setSseLive(false);
    source.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data) as { type?: string };
        if (payload.type === "connected") setSseLive(true);
        else if (
          payload.type === "config-updated" ||
          payload.type === "play-announcement" ||
          payload.type === "flash-now"
        ) {
          refresh();
        }
      } catch {
        // ignore
      }
    };
    const timer = setInterval(refresh, 60_000);
    return () => {
      source.close();
      clearInterval(timer);
    };
  }, [mosque.id]);

  // Merge main-screen & mobile announcements without duplicates
  const seen = new Set<string>();
  const notices: MediaAnnouncementItem[] = [];
  for (const item of [
    ...(widget?.announcements ?? []),
    ...(widget?.mobileAnnouncements ?? []),
  ]) {
    const k = item.id || item.title;
    if (!seen.has(k)) {
      seen.add(k);
      notices.push(item);
    }
  }

  const flashes = widget?.flashMessages ?? [];
  const events = widget?.upcomingEvents ?? [];
  const logoSrc = resolveSafeMediaUrl(widget?.mosque?.logoUrl ?? mosque.logoUrl);

  return (
    <div className="relative min-h-screen overflow-hidden pb-16">
      <div
        aria-hidden="true"
        className="absolute inset-0 geometric-pattern-subtle opacity-45 pointer-events-none"
      />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/mosques/${mosque.slug}/mobile`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Prayer Companion
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold",
                sseLive
                  ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                  : "border-border bg-surface text-muted-foreground"
              )}
            >
              <Wifi className="h-3 w-3" />
              {sseLive ? "Live Sync" : "Bulletin Ready"}
            </span>
            <Link
              href={`/mosques/${mosque.slug}/mobile`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1 text-xs h-8")}
            >
              <Smartphone className="h-3.5 w-3.5" /> Mobile View
            </Link>
            <Link
              href={`/mosques/${mosque.slug}`}
              className={cn(buttonVariants({ size: "sm" }), "gap-1 text-xs h-8")}
            >
              <Tv className="h-3.5 w-3.5" /> 4K TV View <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Sanctuary Header */}
        <div className="sanctuary-card rounded-3xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            {logoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoSrc}
                alt={mosque.name}
                className="h-16 w-16 rounded-2xl object-contain bg-surface border border-border p-1.5"
              />
            ) : (
              <Lottie3DIcon name="media-reel" size={58} />
            )}
            <div>
              <span className="text-[11px] font-black uppercase tracking-[0.2em] text-[var(--islamic-gold)]">
                Public Sanctuary Notice Board
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                {mosque.name}
              </h1>
              {mosque.city && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {mosque.city}
                  {mosque.countryCode ? `, ${mosque.countryCode}` : ""} ·{" "}
                  {notices.length} active notice{notices.length === 1 ? "" : "s"}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Flash Ticker Banner */}
        {flashes.length > 0 && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-5 py-3.5 flex items-start gap-3">
            <Megaphone className="h-4 w-4 text-[var(--islamic-gold)] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm font-semibold text-foreground">
              {flashes.map((f, i) => (
                <p key={i}>{f.content}</p>
              ))}
            </div>
          </div>
        )}

        {/* Active Announcements Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-foreground">
              Announcements &amp; Media Broadcasts
            </h2>
          </div>

          {notices.length === 0 ? (
            <div className="sanctuary-card rounded-3xl p-12 text-center space-y-2">
              <Megaphone className="h-9 w-9 mx-auto text-muted-foreground" />
              <p className="text-sm font-bold text-foreground">No active announcements</p>
              <p className="text-xs text-muted-foreground">
                New notices, lectures, and media broadcasts published by the mosque will appear here
                automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {notices.map((n) => {
                const details = n.details ?? {};
                const imgSrc = resolveSafeMediaUrl(n.imageUrl);
                const rawVid = n.videoUrl ?? "";
                const ytEmbed = parseYouTubeEmbedUrl(rawVid);
                const vidSrc = !ytEmbed ? resolveSafeMediaUrl(rawVid) : null;
                return (
                  <article
                    key={n.id}
                    className="sanctuary-card rounded-3xl overflow-hidden flex flex-col"
                  >
                    {n.type === "VIDEO" && (ytEmbed || vidSrc) && (
                      <div className="aspect-video w-full bg-black relative">
                        {ytEmbed ? (
                          <iframe
                            src={ytEmbed}
                            title={n.title}
                            className="w-full h-full border-0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        ) : vidSrc ? (
                          <video
                            src={vidSrc}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                      </div>
                    )}

                    {n.type !== "VIDEO" && imgSrc && (
                      <div className="aspect-video w-full bg-muted overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgSrc}
                          alt={n.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/12 text-primary border border-primary/25">
                            {details.category || n.type}
                          </span>
                          {n.type === "VIDEO" && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-[var(--islamic-gold)]">
                              <Video className="h-3 w-3" /> Video
                            </span>
                          )}
                        </div>

                        <h3 className="text-lg font-black text-foreground leading-snug">
                          {n.title}
                        </h3>
                        {n.subtitle && (
                          <p className="text-xs font-bold text-[var(--islamic-gold)]">
                            {n.subtitle}
                          </p>
                        )}
                        {n.content && (
                          <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                            {n.content}
                          </p>
                        )}
                      </div>

                      {(details.dateLabel ||
                        details.location ||
                        details.speakerOrContact ||
                        details.qrUrl) && (
                        <div className="pt-3 border-t border-border flex items-end justify-between gap-3">
                          <div className="space-y-1.5 text-xs text-muted-foreground">
                            {details.dateLabel && (
                              <div className="flex items-center gap-1.5 text-foreground font-semibold">
                                <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                                <span>{details.dateLabel}</span>
                              </div>
                            )}
                            {details.location && (
                              <div className="flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-[var(--islamic-gold)] shrink-0" />
                                <span>{details.location}</span>
                              </div>
                            )}
                            {details.speakerOrContact && (
                              <div className="flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5 text-primary shrink-0" />
                                <span>{details.speakerOrContact}</span>
                              </div>
                            )}
                          </div>

                          {details.qrUrl && (
                            <a
                              href={details.qrUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open announcement link"
                              className="rounded-xl bg-white p-1.5 border border-border shrink-0 shadow-xs"
                            >
                              <QRCodeSVG value={details.qrUrl} size={52} level="M" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming Community Events */}
        {events.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-lg font-black text-foreground">Upcoming Community Programs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {events.map((ev) => (
                <div key={ev.id} className="sanctuary-card rounded-2xl p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/15 text-[var(--islamic-gold)]">
                      {ev.category || "Program"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                      <Calendar className="h-3.5 w-3.5" />
                      {new Date(ev.startsAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-foreground">{ev.title}</h3>
                  {ev.description && (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {ev.description}
                    </p>
                  )}
                  {ev.location && (
                    <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[var(--islamic-gold)]" /> {ev.location}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
