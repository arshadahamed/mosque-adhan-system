"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { cn } from "@/lib/utils";

interface NotificationRow {
  id: string;
  type: string;
  channel: string;
  payload?: {
    title?: string;
    message?: string;
    link?: string;
  } | null;
  readAt?: string | null;
  createdAt: string;
}

export function NotificationBell() {
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: items } = useQuery({
    queryKey: ["user-notifications"],
    queryFn: async () => {
      const res = await api.get("/notifications");
      return res.data.data as NotificationRow[];
    },
    enabled: !!accessToken,
    refetchInterval: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.patch(`/notifications/${id}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-notifications"] });
    },
  });

  const readAllMutation = useMutation({
    mutationFn: async () => {
      await api.post("/notifications/read-all");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-notifications"] });
    },
  });

  useEffect(() => {
    if (!open) return;
    const onOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const notifications = items ?? [];
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[13px] font-semibold text-[#061812] shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-4 top-[68px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 rounded-2xl border border-border bg-card shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface/70 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={14} className="text-[var(--gold-ink)]" />
              <span className="text-sm font-semibold text-foreground">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[13px] font-semibold text-primary">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={readAllMutation.isPending}
                onClick={() => readAllMutation.mutate()}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50"
              >
                <CheckCheck size={13} /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border">
            {notifications.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-1">
                <p className="text-sm font-semibold text-foreground">All caught up</p>
                <p className="text-[13px] text-muted-foreground">
                  Timetable updates, new broadcasts, and upcoming mosque events will appear here.
                </p>
              </div>
            ) : (
              notifications.slice(0, 15).map((n) => {
                const isUnread = !n.readAt;
                const title = n.payload?.title || n.type.replace(/_/g, " ");
                const message = n.payload?.message || "";
                const link = n.payload?.link;
                const body = (
                  <div
                    className={cn(
                      "px-4 py-3 transition-colors hover:bg-muted/40 flex items-start gap-2.5",
                      isUnread && "bg-primary/[0.04]"
                    )}
                  >
                    <span
                      className={cn(
                        "mt-1.5 h-2 w-2 rounded-full shrink-0",
                        isUnread ? "bg-amber-500" : "bg-border"
                      )}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-semibold text-foreground leading-snug">{title}</p>
                      {message && (
                        <p className="text-[13px] text-muted-foreground line-clamp-2">{message}</p>
                      )}
                      <p className="text-[13px] text-muted-foreground/80 tabular-nums">
                        {new Date(n.createdAt).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                );

                return link ? (
                  <Link
                    key={n.id}
                    href={link}
                    onClick={() => {
                      if (isUnread) markReadMutation.mutate(n.id);
                      setOpen(false);
                    }}
                    className="block"
                  >
                    {body}
                  </Link>
                ) : (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (isUnread) markReadMutation.mutate(n.id);
                    }}
                    className="w-full text-left cursor-pointer"
                  >
                    {body}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
