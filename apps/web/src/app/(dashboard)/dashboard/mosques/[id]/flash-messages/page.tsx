"use client";

import { use, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { ArrowLeft, Pencil, Plus, Power, Trash2, Zap } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { YesNoToggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

const schema = z.object({
  content: z.string().min(1, "Content required"),
});

type FormData = z.infer<typeof schema>;

interface FlashItem {
  id: string;
  content: string;
  enabled: boolean;
}

export default function FlashMessagesPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<FlashItem | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [apiError, setApiError] = useState("");

  const qKey = ["flash-messages", id];

  const { data, isLoading } = useQuery({
    queryKey: qKey,
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/flash-messages`);
      return res.data.data as FlashItem[];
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
    mutationFn: async (body: { content: string; enabled: boolean }) => {
      await api.post(`/mosques/${id}/flash-messages`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      reset();
      setShowForm(false);
      setApiError("");
    },
    onError: () => setApiError("Failed to save flash message."),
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
    onError: () => setApiError("Failed to update flash message."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (fmId: string) => {
      await api.delete(`/mosques/${id}/flash-messages/${fmId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qKey }),
  });

  const openCreate = () => {
    reset({ content: "" });
    setEnabled(true);
    setEditing(null);
    setShowForm(true);
    setApiError("");
  };

  const openEdit = (fm: FlashItem) => {
    setEditing(fm);
    setValue("content", fm.content);
    setEnabled(fm.enabled);
    setShowForm(true);
    setApiError("");
  };

  const onSubmit = (formData: FormData) => {
    const payload = { content: formData.content, enabled };
    if (editing) updateMutation.mutate({ fmId: editing.id, body: payload });
    else createMutation.mutate(payload);
  };

  const activeTicker = (data ?? [])
    .filter((f) => f.enabled)
    .map((f) => f.content)
    .join("   ✦   ");

  return (
    <div className="space-y-6 max-w-4xl">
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
            <h1 className="text-2xl font-black text-foreground">Flash Messages Ticker</h1>
            <p className="text-xs text-muted-foreground">
              Continuous scrolling marquee messages along the live 4K TV display footer.
            </p>
          </div>
        </div>
        <Button size="sm" onClick={openCreate} className="gap-1.5">
          <Plus size={14} /> New Flash Message
        </Button>
      </div>

      {activeTicker && (
        <div className="rounded-2xl bg-[#071813] border border-amber-500/30 px-4 py-2.5 flex items-center gap-3 overflow-hidden">
          <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 shrink-0">
            Live TV Ticker
          </span>
          <p className="text-xs font-medium text-amber-100/90 truncate">{activeTicker}</p>
        </div>
      )}

      {showForm && (
        <div className="sanctuary-card rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-foreground">
            {editing ? "Edit Flash Message" : "New Flash Message"}
          </h2>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Ticker Content *
              </label>
              <textarea
                {...register("content")}
                rows={3}
                placeholder="Please silence your mobile phones before entering the prayer hall…"
                className="w-full rounded-xl border border-border bg-[var(--input-bg)] px-3.5 py-2 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
              {errors.content && <p className="text-xs text-red-500">{errors.content.message}</p>}
            </div>
            <div className="flex items-center gap-3">
              <YesNoToggle value={enabled} onChange={setEnabled} />
              <span className="text-sm font-medium text-foreground">Enabled on TV Ticker</span>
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
                {isSubmitting ? "Saving…" : editing ? "Save Changes" : "Publish"}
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
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : !data?.length ? (
        <div className="sanctuary-card rounded-3xl text-center py-16 text-muted-foreground">
          <Zap className="h-10 w-10 mx-auto mb-3 text-[var(--islamic-gold)]" />
          <p className="font-semibold text-foreground">No flash messages yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((fm) => (
            <div
              key={fm.id}
              className={cn(
                "rounded-2xl p-4 flex items-start justify-between gap-4 border",
                fm.enabled
                  ? "bg-emerald-500/10 border-emerald-500/25"
                  : "sanctuary-card"
              )}
            >
              <div className="space-y-2 flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">{fm.content}</p>
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={() =>
                    updateMutation.mutate({ fmId: fm.id, body: { enabled: !fm.enabled } })
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full font-bold border cursor-pointer",
                    fm.enabled
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                      : "bg-muted text-muted-foreground border-border"
                  )}
                >
                  <Power size={10} />
                  {fm.enabled ? "Active on TV" : "Paused"}
                </button>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(fm)}
                  aria-label="Edit flash message"
                  className="p-2 rounded-xl border border-border bg-card text-foreground hover:bg-muted cursor-pointer"
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("Delete this flash message?")) deleteMutation.mutate(fm.id);
                  }}
                  disabled={deleteMutation.isPending}
                  aria-label="Delete flash message"
                  className="p-2 rounded-xl border border-red-500/25 bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
