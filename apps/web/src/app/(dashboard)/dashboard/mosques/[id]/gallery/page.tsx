"use client";

import { use, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Check,
  Download,
  HeartHandshake,
  Image as ImageIcon,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Sparkles,
  Trash2,
  Tv,
  Upload,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

interface MosqueImageItem {
  id: string;
  mosqueId: string;
  url: string;
  kind: "exterior" | "interior" | "logo" | "gallery";
}

interface MosqueMeta {
  id: string;
  name: string;
  slug: string;
  city?: string;
  logoUrl?: string | null;
  paymentUrl?: string | null;
  config?: { display?: { bgImageUrl?: string } } | null;
}

const KINDS = ["exterior", "interior", "logo", "gallery"] as const;

const SAMPLE_ASSETS = [
  { label: "Prayer Hall TV Sanctuary", url: "/images/hero-mosque-display.jpg", kind: "interior" as const },
  { label: "Andalusian Courtyard", url: "/images/mosque-courtyard.jpg", kind: "exterior" as const },
  { label: "Sunlit Stone Mihrab", url: "/images/auth-sanctuary.jpg", kind: "interior" as const },
];

const noopSubscribe = () => () => {};
function useWindowOrigin(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => ""
  );
}

function downloadSvgFromRef(container: HTMLDivElement | null, filename: string) {
  if (!container) return;
  const svg = container.querySelector("svg");
  if (!svg) return;
  const serialized = new XMLSerializer().serializeToString(svg);
  const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function MosqueGalleryPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const origin = useWindowOrigin();

  const [urlInput, setUrlInput] = useState("");
  const [kindInput, setKindInput] = useState<(typeof KINDS)[number]>("gallery");
  const [filterKind, setFilterKind] = useState<string>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [editKind, setEditKind] = useState<(typeof KINDS)[number]>("gallery");
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [uploadingFile, setUploadingFile] = useState(false);

  const fileUploadRef = useRef<HTMLInputElement>(null);
  const displayQrRef = useRef<HTMLDivElement>(null);
  const eidQrRef = useRef<HTMLDivElement>(null);
  const donateQrRef = useRef<HTMLDivElement>(null);

  const qKey = ["mosque-images", id];

  const { data: mosque } = useQuery({
    queryKey: ["mosque", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}`);
      return res.data.data as MosqueMeta;
    },
    enabled: !!accessToken,
  });

  const { data: images, isLoading } = useQuery({
    queryKey: qKey,
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/images`);
      return res.data.data as MosqueImageItem[];
    },
    enabled: !!accessToken,
  });

  const addMutation = useMutation({
    mutationFn: async (body: { url: string; kind: string }) => {
      await api.post(`/mosques/${id}/images`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setUrlInput("");
      setErrorMsg("");
      setFeedback("Media asset added to sanctuary gallery.");
      setTimeout(() => setFeedback(""), 3500);
    },
    onError: () => setErrorMsg("Provide a valid http(s) image URL."),
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      imageId,
      body,
    }: {
      imageId: string;
      body: { url: string; kind: string };
    }) => {
      await api.patch(`/mosques/${id}/images/${imageId}`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setEditingId(null);
      setFeedback("Media asset updated.");
      setTimeout(() => setFeedback(""), 3000);
    },
    onError: () => setErrorMsg("Could not update image. Verify the URL is valid."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (imageId: string) => {
      await api.delete(`/mosques/${id}/images/${imageId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qKey }),
  });

  const setWallpaperMutation = useMutation({
    mutationFn: async (bgImageUrl: string) => {
      const merged = { ...(mosque?.config?.display ?? {}), bgImageUrl };
      await api.patch(`/mosques/${id}/config/display`, merged);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mosque", id] });
      queryClient.invalidateQueries({ queryKey: ["mosque-config", id] });
      setFeedback("TV Kiosk wallpaper updated and pushed to live displays!");
      setTimeout(() => setFeedback(""), 4000);
    },
  });

  const setLogoMutation = useMutation({
    mutationFn: async (logoUrl: string) => {
      await api.patch(`/mosques/${id}`, { logoUrl });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mosque", id] });
      setFeedback("Mosque emblem / logo updated!");
      setTimeout(() => setFeedback(""), 3500);
    },
  });

  const activeBg = mosque?.config?.display?.bgImageUrl ?? "";
  const activeLogo = mosque?.logoUrl ?? "";

  const filteredImages = (images ?? []).filter((img) =>
    filterKind === "all" ? true : img.kind === filterKind
  );

  const displayQrUrl = mosque?.slug
    ? `${origin || "https://mawaqit.local"}/mosques/${mosque.slug}/mobile`
    : "";
  const eidQrUrl = mosque?.slug ? `${origin || "https://mawaqit.local"}/mosques/${mosque.slug}/eid` : "";

  const handleGalleryUpload = async (file: File) => {
    if (!accessToken) return;
    setUploadingFile(true);
    setErrorMsg("");
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
      const res = await fetch(`${apiBase}/mosques/${id}/media/upload`, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "image/jpeg",
          Authorization: `Bearer ${accessToken}`,
        },
        body: file,
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: { url: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data?.url) {
        throw new Error(json.error?.message || "Upload failed");
      }
      await api.post(`/mosques/${id}/images`, { url: json.data.url, kind: kindInput });
      queryClient.invalidateQueries({ queryKey: qKey });
      setFeedback("Photo uploaded and added to sanctuary gallery!");
      setTimeout(() => setFeedback(""), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not upload image.");
    } finally {
      setUploadingFile(false);
    }
  };

  const toAbsoluteUrl = (raw: string) => {
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    return `${origin || "http://localhost:3000"}${raw.startsWith("/") ? raw : `/${raw}`}`;
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/dashboard/mosques/${id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Hub
          </Link>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              Media Gallery &amp; QR Poster Kit
            </h1>
            <p className="text-xs text-muted-foreground">
              {mosque?.name ?? "Sanctuary"} · Manage photos, 1-click set TV wallpaper or logo, and
              print mosque QR signs
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-600 dark:text-red-400">
          {errorMsg}
        </div>
      )}

      {/* Add Media Asset Card */}
      <div className="sanctuary-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Plus size={16} className="text-primary" />
            <h2 className="text-sm font-bold text-foreground">Add Media Asset</h2>
          </div>
          <div>
            <input
              ref={fileUploadRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(ev) => {
                const file = ev.target.files?.[0];
                if (file) handleGalleryUpload(file);
                ev.target.value = "";
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={uploadingFile}
              onClick={() => fileUploadRef.current?.click()}
              className="gap-1.5"
            >
              <Upload size={13} />
              {uploadingFile ? "Uploading Photo…" : "Upload Photo from Computer"}
            </Button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!urlInput.trim()) return;
            addMutation.mutate({ url: toAbsoluteUrl(urlInput.trim()), kind: kindInput });
          }}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-7">
            <label className="text-xs font-semibold text-muted-foreground">Image URL</label>
            <Input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://cdn.example.com/mosque-hall.jpg"
              className="mt-1"
              required
            />
          </div>
          <div className="md:col-span-3">
            <label className="text-xs font-semibold text-muted-foreground">Category</label>
            <select
              value={kindInput}
              onChange={(e) => setKindInput(e.target.value as (typeof KINDS)[number])}
              className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground capitalize"
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <Button type="submit" disabled={addMutation.isPending} className="w-full h-11 gap-1.5">
              <Plus size={15} /> Add
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground font-medium">Quick-add sanctuary photos:</span>
          {SAMPLE_ASSETS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                setUrlInput(toAbsoluteUrl(s.url));
                setKindInput(s.kind);
              }}
              className="px-2.5 py-1 rounded-lg border border-border bg-surface text-foreground hover:border-primary/40 transition-colors cursor-pointer"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Gallery Grid */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ImageIcon size={16} className="text-primary" />
            <h2 className="text-sm font-bold text-foreground">
              Sanctuary Assets ({filteredImages.length})
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["all", ...KINDS].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterKind(k)}
                className={cn(
                  "px-3 py-1 rounded-xl text-xs font-bold capitalize border transition-colors cursor-pointer",
                  filterKind === k
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-surface text-muted-foreground border-border hover:text-foreground"
                )}
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-64 rounded-2xl" />
            ))}
          </div>
        ) : !filteredImages.length ? (
          <div className="sanctuary-card rounded-2xl py-12 text-center text-sm text-muted-foreground">
            No images in this category yet. Add an image URL above or click a quick-add sample.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredImages.map((img) => {
              const isWallpaper = activeBg === img.url;
              const isLogo = activeLogo === img.url;
              const isEditing = editingId === img.id;

              return (
                <div key={img.id} className="sanctuary-card rounded-2xl overflow-hidden flex flex-col">
                  <div className="relative aspect-video bg-muted overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url}
                      alt={`${mosque?.name ?? "Mosque"} ${img.kind}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/65 text-white backdrop-blur-md">
                        {img.kind}
                      </span>
                      {isWallpaper && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-500 text-white">
                          <Check size={10} /> TV Wallpaper
                        </span>
                      )}
                      {isLogo && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-500 text-black">
                          <Sparkles size={10} /> Logo
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                    {isEditing ? (
                      <div className="space-y-2">
                        <Input
                          value={editUrl}
                          onChange={(e) => setEditUrl(e.target.value)}
                          className="h-9 text-xs"
                        />
                        <select
                          value={editKind}
                          onChange={(e) => setEditKind(e.target.value as (typeof KINDS)[number])}
                          className="w-full h-9 rounded-xl border border-border bg-surface px-2.5 text-xs text-foreground capitalize"
                        >
                          {KINDS.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={updateMutation.isPending}
                            onClick={() =>
                              updateMutation.mutate({
                                imageId: img.id,
                                body: { url: editUrl, kind: editKind },
                              })
                            }
                          >
                            Save
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs font-mono text-muted-foreground truncate">{img.url}</p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border">
                          <button
                            type="button"
                            disabled={setWallpaperMutation.isPending}
                            onClick={() => setWallpaperMutation.mutate(img.url)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-primary/10 text-primary hover:bg-primary/18 transition-colors cursor-pointer"
                          >
                            <Tv size={12} /> Set TV BG
                          </button>
                          <button
                            type="button"
                            disabled={setLogoMutation.isPending}
                            onClick={() => setLogoMutation.mutate(img.url)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500/12 text-[var(--islamic-gold)] hover:bg-amber-500/20 transition-colors cursor-pointer"
                          >
                            <Sparkles size={12} /> Set Logo
                          </button>
                          <div className="ml-auto flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(img.id);
                                setEditUrl(img.url);
                                setEditKind(img.kind);
                              }}
                              aria-label="Edit media"
                              className="p-1.5 rounded-lg border border-border bg-surface text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm("Remove this asset from the gallery?")) {
                                  deleteMutation.mutate(img.id);
                                }
                              }}
                              aria-label="Delete media"
                              className="p-1.5 rounded-lg border border-red-500/25 bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Printable QR Poster Kit */}
      <div className="sanctuary-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-[var(--islamic-gold)] flex items-center justify-center">
              <QrCode size={20} />
            </div>
            <div>
              <h2 className="text-base font-black text-foreground">
                Printable Mosque QR Poster Kit
              </h2>
              <p className="text-xs text-muted-foreground">
                Download high-resolution SVG QR codes for prayer-hall entrances, shoe racks &amp;
                donation stands.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="gap-1.5 print:hidden"
          >
            <Printer size={14} /> Print QR Sheet
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Live Prayer Times QR Poster */}
          <div className="rounded-2xl border border-border bg-surface p-5 flex flex-col sm:flex-row lg:flex-col items-center gap-4 text-center">
            <div
              ref={displayQrRef}
              className="p-3.5 rounded-2xl bg-white shadow-sm border border-black/10 shrink-0"
            >
              {displayQrUrl && (
                <QRCodeSVG
                  value={displayQrUrl}
                  size={132}
                  level="H"
                  bgColor="#ffffff"
                  fgColor="#0f2922"
                />
              )}
            </div>
            <div className="space-y-2 min-w-0 w-full">
              <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
                Prayer Times &amp; Live Board
              </p>
              <h3 className="text-base font-black text-foreground">
                {mosque?.name ?? "Mosque"}
              </h3>
              <p className="text-xs text-muted-foreground">
                Scan to view today&apos;s Adhan &amp; Iqamah times, Jumu&apos;ah schedule, and
                community events on your phone.
              </p>
              <p className="text-[11px] font-mono text-muted-foreground truncate">{displayQrUrl}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadSvgFromRef(
                    displayQrRef.current,
                    `${mosque?.slug ?? "mosque"}-prayer-times-qr.svg`
                  )
                }
                className="gap-1.5 print:hidden"
              >
                <Download size={13} /> Download SVG
              </Button>
            </div>
          </div>

          {/* Eid Special Display QR Poster */}
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/6 p-5 flex flex-col sm:flex-row lg:flex-col items-center gap-4 text-center">
            <div
              ref={eidQrRef}
              className="p-3.5 rounded-2xl bg-white shadow-sm border border-black/10 shrink-0"
            >
              {eidQrUrl && (
                <QRCodeSVG
                  value={eidQrUrl}
                  size={132}
                  level="H"
                  bgColor="#ffffff"
                  fgColor="#0b4a32"
                />
              )}
            </div>
            <div className="space-y-2 min-w-0 w-full">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--islamic-gold)]">
                ✦ Eid Mubarak Special Display
              </p>
              <h3 className="text-base font-black text-foreground">Eid Salah &amp; Takbirat</h3>
              <p className="text-xs text-muted-foreground">
                Share Eid Jama&apos;ah sessions, Imam/hall assignments, Fitrana &amp; Qurbani
                guidance directly with worshippers.
              </p>
              <p className="text-[11px] font-mono text-muted-foreground truncate">{eidQrUrl}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadSvgFromRef(
                    eidQrRef.current,
                    `${mosque?.slug ?? "mosque"}-eid-display-qr.svg`
                  )
                }
                className="gap-1.5 print:hidden"
              >
                <Download size={13} /> Download SVG
              </Button>
            </div>
          </div>

          {/* Sadaqah / Donation QR Poster */}
          <div className="rounded-2xl border border-border bg-surface p-5 flex flex-col sm:flex-row lg:flex-col items-center justify-center gap-4 text-center">
            {mosque?.paymentUrl ? (
              <>
                <div
                  ref={donateQrRef}
                  className="p-3.5 rounded-2xl bg-white shadow-sm border border-black/10 shrink-0"
                >
                  <QRCodeSVG
                    value={mosque.paymentUrl}
                    size={132}
                    level="H"
                    bgColor="#ffffff"
                    fgColor="#784f0f"
                  />
                </div>
                <div className="space-y-2 text-center sm:text-left min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--islamic-gold)]">
                    Support Your Mosque · Sadaqah
                  </p>
                  <h3 className="text-base font-black text-foreground">Direct Donation QR</h3>
                  <p className="text-xs text-muted-foreground">
                    Also automatically displayed in the live 4K TV footer when configured.
                  </p>
                  <p className="text-[11px] font-mono text-muted-foreground truncate">
                    {mosque.paymentUrl}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadSvgFromRef(
                        donateQrRef.current,
                        `${mosque?.slug ?? "mosque"}-donation-qr.svg`
                      )
                    }
                    className="gap-1.5 print:hidden"
                  >
                    <Download size={13} /> Download SVG
                  </Button>
                </div>
              </>
            ) : (
              <div className="w-full py-6 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-[var(--islamic-gold)] flex items-center justify-center mx-auto">
                  <HeartHandshake size={22} />
                </div>
                <h3 className="text-sm font-bold text-foreground">Donation QR Not Configured</h3>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                  Add a donation or Stripe payment URL in Sanctuary Details to unlock printable
                  Sadaqah QR posters and live TV footer donation codes.
                </p>
                <Link
                  href={`/dashboard/mosques/${id}/edit`}
                  className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
                >
                  Configure Payment URL →
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
