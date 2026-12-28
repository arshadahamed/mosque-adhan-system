"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Accessibility,
  ArrowUpRight,
  Building2,
  Car,
  Compass,
  Droplets,
  LayoutGrid,
  LocateFixed,
  MapPin,
  Navigation,
  Smartphone,
  Sparkles,
  Star,
  Tv,
  Users,
  Wifi,
} from "lucide-react";
import {
  calculateDistanceKm,
  calculateQiblaBearing,
  formatCompassDirection,
  formatDistance,
} from "@/lib/display-utils";
import { useSavedMosques } from "@/lib/sanctuary-chime";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

export interface PublicMosqueItem {
  id: string;
  slug: string;
  name: string;
  city: string;
  countryCode: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  status: string;
  associationName?: string | null;
  facilities?: Record<string, boolean> | null;
}

type FacilityKey = "wudu" | "women" | "parking" | "accessible";

const FACILITY_FILTERS: Array<{ key: FacilityKey; label: string; icon: React.ElementType }> = [
  { key: "wudu", label: "Wudu", icon: Droplets },
  { key: "women", label: "Sisters Space", icon: Users },
  { key: "parking", label: "Parking", icon: Car },
  { key: "accessible", label: "Accessible", icon: Accessibility },
];

function hasFacility(fac: Record<string, boolean> | null | undefined, key: FacilityKey): boolean {
  if (!fac) return false;
  if (key === "wudu") return Boolean(fac.wudu || fac.wuduFacilities);
  if (key === "women") return Boolean(fac.womenSpace || fac.womenSection);
  if (key === "parking") return Boolean(fac.parking);
  return Boolean(fac.handicap || fac.wheelchairAccess);
}

export function MosquesDirectoryClient({
  mosques,
  hasSearchFilter,
}: {
  mosques: PublicMosqueItem[];
  hasSearchFilter: boolean;
}) {
  const { savedIds, isSaved, toggleSaved } = useSavedMosques();
  const [onlySaved, setOnlySaved] = useState(false);
  const [activeFacilities, setActiveFacilities] = useState<FacilityKey[]>([]);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  const handleNearMe = () => {
    if (userCoords) {
      setUserCoords(null);
      setGeoError("");
      return;
    }
    if (!navigator.geolocation) {
      setGeoError("Geolocation is not supported in this browser.");
      return;
    }
    setLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setGeoError("Location permission denied or unavailable.");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const toggleFacility = (key: FacilityKey) => {
    setActiveFacilities((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const enriched = mosques
    .map((m) => {
      const hasCoords =
        typeof m.latitude === "number" &&
        typeof m.longitude === "number" &&
        (m.latitude !== 0 || m.longitude !== 0);
      const distanceKm =
        userCoords && hasCoords
          ? calculateDistanceKm(userCoords.lat, userCoords.lng, m.latitude!, m.longitude!)
          : null;
      return { ...m, hasCoords, distanceKm, pinned: isSaved(m.slug) };
    })
    .filter((m) => {
      if (onlySaved && !m.pinned) return false;
      for (const req of activeFacilities) {
        if (!hasFacility(m.facilities, req)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (userCoords) {
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
      }
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return 0;
    });

  return (
    <div className="space-y-5">
      {/* Interactive Near Me + Saved + Facility Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNearMe}
            disabled={locating}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer",
              userCoords
                ? "border-primary bg-primary text-primary-foreground shadow-xs"
                : "border-border bg-card text-foreground hover:border-primary/40"
            )}
          >
            <LocateFixed className={cn("h-3.5 w-3.5", locating && "animate-spin")} />
            {locating ? "Locating…" : userCoords ? "Sorted Near Me ✓" : "Near Me (GPS)"}
          </button>

          <button
            type="button"
            onClick={() => setOnlySaved((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer",
              onlySaved
                ? "border-amber-500/50 bg-amber-500/15 text-[var(--islamic-gold)]"
                : "border-border bg-card text-foreground hover:border-amber-500/40"
            )}
          >
            <Star className={cn("h-3.5 w-3.5", onlySaved && "fill-current")} />
            Saved ({savedIds.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FACILITY_FILTERS.map(({ key, label, icon: Icon }) => {
            const active = activeFacilities.includes(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleFacility(key)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  active
                    ? "border-primary/40 bg-primary/12 text-primary font-bold"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3 w-3" /> {label}
              </button>
            );
          })}
        </div>
      </div>

      {geoError && (
        <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2">
          {geoError}
        </p>
      )}

      {enriched.length === 0 ? (
        <div className="sanctuary-card rounded-3xl py-16 px-6 text-center max-w-lg mx-auto">
          <div className="mx-auto mb-4 flex justify-center">
            <Lottie3DIcon name="crescent" size={74} />
          </div>
          <h2 className="text-lg font-bold text-foreground mb-1">No matching mosques found</h2>
          <p className="text-sm text-muted-foreground mb-5">
            {onlySaved || activeFacilities.length > 0 || hasSearchFilter
              ? "Try clearing your Saved, Facility, or search filters."
              : "No mosques have been published yet. Register the first sanctuary to launch a live display."}
          </p>
          <div className="flex justify-center gap-3">
            {(onlySaved || activeFacilities.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setOnlySaved(false);
                  setActiveFacilities([]);
                }}
                className="rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                Reset quick filters
              </button>
            )}
            {hasSearchFilter && (
              <Link
                href="/mosques"
                className="rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Clear search
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {enriched.map((m) => {
            const isOnline = m.status === "ONLINE";
            const fac = m.facilities ?? {};
            const qiblaDeg = m.hasCoords
              ? calculateQiblaBearing(m.latitude!, m.longitude!)
              : null;

            const amenities = [
              (fac.wudu || fac.wuduFacilities) && { label: "Wudu", icon: Droplets },
              (fac.womenSpace || fac.womenSection) && { label: "Women", icon: Users },
              fac.parking && { label: "Parking", icon: Car },
              (fac.handicap || fac.wheelchairAccess) && {
                label: "Accessible",
                icon: Accessibility,
              },
            ].filter(Boolean) as Array<{ label: string; icon: React.ElementType }>;

            return (
              <div
                key={m.id}
                className={cn(
                  "sanctuary-card group rounded-2xl p-6 flex flex-col justify-between gap-5 hover:-translate-y-1 transition-all",
                  m.pinned && "ring-1 ring-amber-500/40"
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSaved(m.slug)}
                        title={m.pinned ? "Remove from saved mosques" : "Save / pin this mosque"}
                        className={cn(
                          "flex h-8 w-8 items-center justify-center rounded-xl border transition-colors cursor-pointer",
                          m.pinned
                            ? "border-amber-500/40 bg-amber-500/15 text-[var(--islamic-gold)]"
                            : "border-border bg-surface text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Star className={cn("h-3.5 w-3.5", m.pinned && "fill-current")} />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {m.distanceKm !== null && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                          <Navigation className="h-2.5 w-2.5" />
                          {formatDistance(m.distanceKm)}
                        </span>
                      )}
                      {qiblaDeg !== null && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                          <Compass className="h-3 w-3 text-[var(--islamic-gold)]" />
                          {qiblaDeg}° {formatCompassDirection(qiblaDeg)}
                        </span>
                      )}
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide",
                          isOnline
                            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                            : "bg-muted text-muted-foreground border border-border"
                        )}
                      >
                        <Wifi className="h-3 w-3" />
                        {m.status}
                      </span>
                    </div>
                  </div>

                  <div>
                    <Link
                      href={`/mosques/${m.slug}/mobile`}
                      className="text-lg font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2"
                    >
                      {m.name}
                    </Link>
                    {m.associationName && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                        {m.associationName}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--islamic-gold)]" />
                    <span className="line-clamp-1">
                      {m.address ? `${m.address}, ` : ""}
                      {m.city}, {m.countryCode}
                    </span>
                  </div>

                  {amenities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {amenities.map(({ label, icon: Icon }) => (
                        <span
                          key={label}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
                        >
                          <Icon className="h-3 w-3 text-primary" />
                          {label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border pt-4 text-xs font-bold">
                  <Link
                    href={`/mosques/${m.slug}`}
                    className="inline-flex items-center gap-1.5 text-primary hover:underline"
                  >
                    <Tv className="h-3.5 w-3.5" />
                    Observatory Kiosk
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/mosques/${m.slug}/mobile`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <Smartphone className="h-3 w-3" />
                      Mobile
                    </Link>
                    <Link
                      href={`/mosques/${m.slug}/portrait`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                      9:16
                    </Link>
                    <Link
                      href={`/mosques/${m.slug}/eid`}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-bold text-[var(--islamic-gold)] hover:bg-amber-500/20 transition-colors"
                    >
                      <Sparkles className="h-3 w-3" />
                      Eid
                    </Link>
                    <Link
                      href={`/mosques/${m.slug}/classic`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <LayoutGrid className="h-3 w-3" />
                      Classic
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
