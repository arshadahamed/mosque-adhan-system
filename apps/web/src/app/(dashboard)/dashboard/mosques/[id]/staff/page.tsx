"use client";

import { use, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, ArrowRightLeft, Shield, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { YesNoToggle } from "@/components/ui/toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

interface StaffMember {
  id: string;
  userId: string;
  mosqueId: string;
  role: "MOSQUE_ADMIN" | "STAFF" | "SUPER_ADMIN";
  user: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    role: string;
  };
}

function getErrMsg(err: unknown, fallback: string): string {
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
  return fallback;
}

export default function MosqueStaffPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken, user: currentUser } = useAuthStore();
  const queryClient = useQueryClient();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"MOSQUE_ADMIN" | "STAFF">("STAFF");
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [transferEmail, setTransferEmail] = useState("");
  const [keepSelfAsStaff, setKeepSelfAsStaff] = useState(true);

  const qKey = ["mosque-staff", id];

  const { data: mosque } = useQuery({
    queryKey: ["mosque", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}`);
      return res.data.data as { name?: string };
    },
    enabled: !!accessToken,
  });

  const { data: members, isLoading } = useQuery({
    queryKey: qKey,
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/users`);
      return res.data.data as StaffMember[];
    },
    enabled: !!accessToken,
  });

  const inviteMutation = useMutation({
    mutationFn: async (body: { email: string; role: "MOSQUE_ADMIN" | "STAFF" }) => {
      await api.post(`/mosques/${id}/users`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setEmail("");
      setErrorMsg("");
      setFeedback("Team member added and granted sanctuary access.");
      setTimeout(() => setFeedback(""), 4000);
    },
    onError: (e: unknown) => {
      setFeedback("");
      setErrorMsg(getErrMsg(e, "Failed to assign member."));
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({
      userId,
      nextRole,
    }: {
      userId: string;
      nextRole: "MOSQUE_ADMIN" | "STAFF";
    }) => {
      await api.patch(`/mosques/${id}/users/${userId}`, { role: nextRole });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setErrorMsg("");
      setFeedback("Member role updated.");
      setTimeout(() => setFeedback(""), 3000);
    },
    onError: (e: unknown) => setErrorMsg(getErrMsg(e, "Failed to update role.")),
  });

  const removeMutation = useMutation({
    mutationFn: async (userId: string) => {
      await api.delete(`/mosques/${id}/users/${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setErrorMsg("");
      setFeedback("Access revoked.");
      setTimeout(() => setFeedback(""), 3000);
    },
    onError: (e: unknown) => setErrorMsg(getErrMsg(e, "Could not revoke access.")),
  });

  const transferMutation = useMutation({
    mutationFn: async (body: { email: string; keepSelfAsStaff: boolean }) => {
      await api.post(`/mosques/${id}/transfer`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setTransferEmail("");
      setErrorMsg("");
      setFeedback("Sanctuary Mosque Admin ownership transferred.");
      setTimeout(() => setFeedback(""), 4500);
    },
    onError: (e: unknown) => {
      setFeedback("");
      setErrorMsg(getErrMsg(e, "Could not transfer ownership."));
    },
  });

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    inviteMutation.mutate({ email: email.trim().toLowerCase(), role });
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Link
            href={`/dashboard/mosques/${id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Hub
          </Link>
          <Lottie3DIcon name="security" size={48} />
          <div>
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              Staff &amp; RBAC Access
            </h1>
            <p className="text-xs text-muted-foreground">
              {mosque?.name ?? "Sanctuary"} · Assign Imam, Mosque Admins &amp; volunteer staff by
              email
            </p>
          </div>
        </div>
      </div>

      {/* Role Guide + Invite Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleInvite}
          className="lg:col-span-7 sanctuary-card rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <UserPlus size={17} className="text-primary" />
            <h2 className="text-sm font-bold text-foreground">Assign Registered User by Email</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-muted-foreground">
                User Email Address
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="volunteer@mosque.org"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Sanctuary Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "MOSQUE_ADMIN" | "STAFF")}
                className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                <option value="STAFF">Staff</option>
                <option value="MOSQUE_ADMIN">Mosque Admin</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={inviteMutation.isPending} className="gap-1.5">
              <UserPlus size={15} />
              {inviteMutation.isPending ? "Assigning…" : "Grant Sanctuary Access"}
            </Button>
            <span className="text-xs text-muted-foreground">
              Public accounts are automatically promoted on assignment.
            </span>
          </div>

          {feedback && (
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
              {feedback}
            </p>
          )}
          {errorMsg && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded-xl px-3 py-2">
              {errorMsg}
            </p>
          )}
        </form>

        <div className="lg:col-span-5 sanctuary-card rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-foreground">Role Permissions Matrix</h2>
          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl border border-primary/20 bg-primary/6 p-3">
              <div className="flex items-center gap-1.5 font-bold text-primary">
                <ShieldCheck size={14} /> Mosque Admin
              </div>
              <p className="text-muted-foreground mt-1 leading-relaxed">
                Full control over Adhan timetables, Iqamah offsets, live TV broadcasts, staff
                invitations, media gallery, and sanctuary profile.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-3">
              <div className="flex items-center gap-1.5 font-bold text-foreground">
                <Shield size={14} className="text-[var(--islamic-gold)]" /> Staff / Volunteer
              </div>
              <p className="text-muted-foreground mt-1 leading-relaxed">
                Manages announcements, flash tickers, community events, gallery images, and routine
                timetable edits without global mosque creation privileges.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Active Team Roster */}
      <div className="sanctuary-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border bg-surface/60 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Users size={14} className="text-primary" />
            <span>Authorized Members ({members?.length ?? 0})</span>
          </div>
        </div>

        {isLoading ? (
          <div className="divide-y divide-border">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="px-5 py-4 flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-32" />
                </div>
                <Skeleton className="h-8 w-32 rounded-xl" />
              </div>
            ))}
          </div>
        ) : !members?.length ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            No staff members assigned yet. Add your first Mosque Admin or Staff member above.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {members.map((m) => {
              const fullName = [m.user.firstName, m.user.lastName].filter(Boolean).join(" ");
              const initials = (fullName || m.user.email).slice(0, 2).toUpperCase();
              const isSelf = currentUser?.id === m.userId;
              return (
                <div
                  key={m.id}
                  className="px-5 py-4 flex flex-wrap sm:flex-nowrap items-center gap-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="w-9 h-9 rounded-full bg-primary/12 text-primary font-black text-xs flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-foreground truncate">
                        {fullName || m.user.email}
                      </p>
                      {isSelf && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-primary/12 text-primary">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {m.user.email} · Global: {m.user.role}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Role for ${m.user.email}`}
                      value={m.role === "SUPER_ADMIN" ? "MOSQUE_ADMIN" : m.role}
                      disabled={updateRoleMutation.isPending}
                      onChange={(e) =>
                        updateRoleMutation.mutate({
                          userId: m.userId,
                          nextRole: e.target.value as "MOSQUE_ADMIN" | "STAFF",
                        })
                      }
                      className="h-9 rounded-xl border border-border bg-surface px-2.5 text-xs font-bold text-foreground cursor-pointer"
                    >
                      <option value="MOSQUE_ADMIN">Mosque Admin</option>
                      <option value="STAFF">Staff</option>
                    </select>

                    <button
                      type="button"
                      disabled={removeMutation.isPending}
                      onClick={() => {
                        if (confirm(`Revoke access for ${m.user.email}?`)) {
                          removeMutation.mutate(m.userId);
                        }
                      }}
                      title="Revoke access"
                      aria-label={`Revoke access for ${m.user.email}`}
                      className="p-2 rounded-xl border border-red-500/25 bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-colors cursor-pointer disabled:opacity-50"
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

      {/* Transfer Sanctuary Ownership (FR-2.7) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!transferEmail.trim()) return;
          if (
            confirm(
              `Transfer Mosque Admin ownership to ${transferEmail.trim().toLowerCase()}?`
            )
          ) {
            transferMutation.mutate({
              email: transferEmail.trim().toLowerCase(),
              keepSelfAsStaff,
            });
          }
        }}
        className="sanctuary-card rounded-2xl p-5 space-y-4 border border-amber-500/25"
      >
        <div className="flex items-center gap-2">
          <ArrowRightLeft size={16} className="text-[var(--islamic-gold)]" />
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Transfer Sanctuary Administration
            </h2>
            <p className="text-xs text-muted-foreground">
              Promote another registered administrator or Imam to full Mosque Admin ownership.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-6">
            <label className="text-xs font-semibold text-muted-foreground">
              New Mosque Admin Email
            </label>
            <Input
              type="email"
              required
              value={transferEmail}
              onChange={(e) => setTransferEmail(e.target.value)}
              placeholder="new-imam@mosque.org"
              className="mt-1"
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2.5 h-11">
            <YesNoToggle value={keepSelfAsStaff} onChange={setKeepSelfAsStaff} />
            <span className="text-xs font-medium text-foreground">Keep me as Staff</span>
          </div>
          <div className="md:col-span-3">
            <Button
              type="submit"
              variant="outline"
              disabled={transferMutation.isPending || !transferEmail.trim()}
              className="w-full gap-1.5 border-amber-500/35 text-[var(--islamic-gold)] hover:bg-amber-500/10"
            >
              <ArrowRightLeft size={14} />
              {transferMutation.isPending ? "Transferring…" : "Transfer"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
