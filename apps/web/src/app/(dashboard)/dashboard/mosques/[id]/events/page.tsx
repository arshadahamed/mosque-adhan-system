"use client";

import { use, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { ArrowLeft, Calendar, MapPin, Pencil, Plus, Trash2, Tv, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

const schema = z.object({
  title: z.string().min(1, "Title required"),
  description: z.string().optional(),
  category: z.string().optional(),
  startsAt: z.string().min(1, "Start date required"),
  endsAt: z.string().optional(),
  location: z.string().optional(),
  imageUrl: z
    .string()
    .refine(
      (v) => v === "" || /^https?:\/\/.+/.test(v) || /^\/[a-zA-Z0-9._/-]+$/.test(v),
      "Valid http(s) URL or local media path required"
    )
    .optional(),
});

type FormData = z.infer<typeof schema>;

interface MosqueEvent {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  imageUrl?: string | null;
}

const CATEGORY_PRESETS = ["Lecture", "Tafsir", "Quran Class", "Youth", "Iftar", "Charity", "Community"];

function getErr(err: unknown): string {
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
  return "Failed.";
}

export default function EventsPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<MosqueEvent | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [apiError, setApiError] = useState("");
  const [timeFilter, setTimeFilter] = useState<"upcoming" | "past" | "all">("upcoming");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const posterFileRef = useRef<HTMLInputElement>(null);

  const qKey = ["events", id];

  const { data, isLoading } = useQuery({
    queryKey: qKey,
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/events?upcoming=false`);
      return res.data.data as MosqueEvent[];
    },
    enabled: !!accessToken,
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const createMutation = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      await api.post(`/mosques/${id}/events`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      reset();
      setShowForm(false);
      setApiError("");
    },
    onError: (e: unknown) => setApiError(getErr(e)),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ evtId, body }: { evtId: string; body: Record<string, unknown> }) => {
      await api.patch(`/mosques/${id}/events/${evtId}`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      reset();
      setEditing(null);
      setShowForm(false);
      setApiError("");
    },
    onError: (e: unknown) => setApiError(getErr(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (evtId: string) => {
      await api.delete(`/mosques/${id}/events/${evtId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qKey }),
  });

  const openCreate = () => {
    reset({ title: "", description: "", category: "", startsAt: "", endsAt: "", location: "", imageUrl: "" });
    setEditing(null);
    setShowForm(true);
    setApiError("");
  };

  const openEdit = (evt: MosqueEvent) => {
    setEditing(evt);
    setValue("title", evt.title);
    setValue("description", evt.description ?? "");
    setValue("category", evt.category ?? "");
    setValue("startsAt", evt.startsAt ? evt.startsAt.slice(0, 16) : "");
    setValue("endsAt", evt.endsAt ? evt.endsAt.slice(0, 16) : "");
    setValue("location", evt.location ?? "");
    setValue("imageUrl", evt.imageUrl ?? "");
    setShowForm(true);
    setApiError("");
  };

  const handlePosterUpload = async (file: File) => {
    if (!accessToken) return;
    setUploadingPoster(true);
    setApiError("");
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
        throw new Error(json.error?.message || "Poster upload failed");
      }
      setValue("imageUrl", json.data.url, { shouldValidate: true });
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Could not upload poster.");
    } finally {
      setUploadingPoster(false);
    }
  };

  const onSubmit = (formData: FormData) => {
    const normalized: Record<string, unknown> = {
      ...formData,
      imageUrl: formData.imageUrl || undefined,
      startsAt: new Date(formData.startsAt).toISOString(),
      endsAt: formData.endsAt ? new Date(formData.endsAt).toISOString() : undefined,
    };
    if (editing) updateMutation.mutate({ evtId: editing.id, body: normalized });
    else createMutation.mutate(normalized);
  };

  const nowMs = new Date().getTime();
  const allEvents = data ?? [];
  const upcomingIdsOnTv = new Set(
    allEvents
      .filter((e) => new Date(e.startsAt).getTime() >= nowMs)
      .slice(0, 3)
      .map((e) => e.id)
  );

  const categories = Array.from(
    new Set(allEvents.map((e) => e.category).filter((c): c is string => Boolean(c)))
  );

  const filtered = allEvents.filter((evt) => {
    const startMs = new Date(evt.startsAt).getTime();
    if (timeFilter === "upcoming" && startMs < nowMs) return false;
    if (timeFilter === "past" && startMs >= nowMs) return false;
    if (categoryFilter !== "ALL" && evt.category !== categoryFilter) return false;
    return true;
  });

  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString() : "");

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/dashboard/mosques/${id}`}
            className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Hub
          </Link>
          <div>
            <h1 className="text-2xl font-black text-foreground">Community Events &amp; Programs</h1>
            <p className="text-xs text-muted-foreground">
              The next 3 upcoming events automatically rotate inside your live 4K Kiosk Community Hub.
            </p>
          </div>
        </div>
        <Button size="sm" onClick={openCreate} className="gap-1.5">
          <Plus size={14} /> New Event
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-surface p-1 border border-border">
          {(["upcoming", "past", "all"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTimeFilter(tab)}
              className={cn(
                "px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer",
                timeFilter === tab
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {["ALL", ...categories].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  "px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer",
                  categoryFilter === cat
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-surface text-muted-foreground border-border hover:text-foreground"
                )}
              >
                {cat === "ALL" ? "All Categories" : cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {showForm && (
        <div className="sanctuary-card rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-foreground">
            {editing ? "Edit Community Event" : "Publish New Community Event"}
          </h2>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Event Title *
                </label>
                <Input placeholder="Friday Tafsir Circle" {...register("title")} />
                {errors.title && <p className="text-xs text-red-500">{errors.title.message}</p>}
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Description
                </label>
                <textarea
                  {...register("description")}
                  rows={3}
                  placeholder="Share speaker name, topic, or registration note…"
                  className="w-full rounded-xl border border-border bg-[var(--input-bg)] px-3.5 py-2 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Category
                </label>
                <Input placeholder="e.g. Lecture, Tafsir" {...register("category")} />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {CATEGORY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setValue("category", preset)}
                      className="text-[10px] px-2 py-0.5 rounded-md border border-border bg-surface text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Hall / Location
                </label>
                <Input placeholder="Main Prayer Hall" {...register("location")} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Starts At *
                </label>
                <Input type="datetime-local" {...register("startsAt")} />
                {errors.startsAt && (
                  <p className="text-xs text-red-500">{errors.startsAt.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Ends At
                </label>
                <Input type="datetime-local" {...register("endsAt")} />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Poster Image URL or Upload (Optional)
                  </label>
                  <input
                    ref={posterFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(ev) => {
                      const f = ev.target.files?.[0];
                      if (f) handlePosterUpload(f);
                      ev.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingPoster}
                    onClick={() => posterFileRef.current?.click()}
                    className="h-7 gap-1 text-xs"
                  >
                    <Upload size={12} />
                    {uploadingPoster ? "Uploading…" : "Upload Poster"}
                  </Button>
                </div>
                <Input placeholder="https://cdn.example.com/event-poster.jpg or upload above" {...register("imageUrl")} />
                {errors.imageUrl && <p className="text-xs text-red-500">{errors.imageUrl.message}</p>}
              </div>
            </div>
            {apiError && (
              <p className="text-sm text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 p-2.5 rounded-xl">
                {apiError}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={isSubmitting || createMutation.isPending || updateMutation.isPending}
              >
                {isSubmitting ? "Saving…" : editing ? "Save Changes" : "Publish Event"}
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
        <p className="text-muted-foreground text-sm">Loading events…</p>
      ) : !filtered.length ? (
        <div className="sanctuary-card rounded-3xl text-center py-16 text-muted-foreground">
          <Calendar className="h-10 w-10 mx-auto mb-3 text-[var(--islamic-gold)]" />
          <p className="font-semibold text-foreground">No events in this view</p>
          <p className="text-xs mt-1">
            Click &ldquo;+ New Event&rdquo; to publish a community program or switch the time filter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((evt) => {
            const onTv = upcomingIdsOnTv.has(evt.id);
            const evDate = new Date(evt.startsAt);
            return (
              <div
                key={evt.id}
                className="sanctuary-card rounded-2xl p-4 flex flex-wrap sm:flex-nowrap items-start gap-4"
              >
                <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex flex-col items-center justify-center shrink-0">
                  <span className="text-[10px] font-black uppercase text-primary">
                    {evDate.toLocaleDateString("en-US", { month: "short" })}
                  </span>
                  <span className="text-xl font-black text-foreground leading-none">
                    {evDate.getDate()}
                  </span>
                </div>

                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-foreground">{evt.title}</span>
                    {evt.category && (
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-primary/12 text-primary font-semibold">
                        {evt.category}
                      </span>
                    )}
                    {onTv && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                        <Tv size={10} /> Live on Kiosk
                      </span>
                    )}
                  </div>
                  {evt.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2">{evt.description}</p>
                  )}
                  <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                    <span>
                      {fmt(evt.startsAt)}
                      {evt.endsAt ? ` → ${fmt(evt.endsAt)}` : ""}
                    </span>
                    {evt.location && (
                      <span className="inline-flex items-center gap-1">
                        · <MapPin size={11} /> {evt.location}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(evt)}
                    aria-label="Edit event"
                    className="p-2 rounded-xl border border-border bg-surface text-foreground hover:bg-muted cursor-pointer"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm("Delete this event?")) deleteMutation.mutate(evt.id);
                    }}
                    disabled={deleteMutation.isPending}
                    aria-label="Delete event"
                    className="p-2 rounded-xl border border-red-500/25 bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
