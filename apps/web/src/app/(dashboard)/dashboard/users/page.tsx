"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  Laptop,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { YesNoToggle } from "@/components/ui/toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

type GlobalRole = "SUPER_ADMIN" | "MOSQUE_ADMIN" | "STAFF" | "PUBLIC";

interface PlatformUserItem {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  locale: string;
  role: GlobalRole;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  status: string;
  createdAt: string;
  _count: { sessions: number };
  mosqueLinks: Array<{
    role: GlobalRole;
    mosque: { id: string; name: string; slug: string };
  }>;
}

const ROLE_FILTERS: Array<{ value: "ALL" | GlobalRole; label: string }> = [
  { value: "ALL", label: "All Roles" },
  { value: "SUPER_ADMIN", label: "Super Admins" },
  { value: "MOSQUE_ADMIN", label: "Mosque Admins" },
  { value: "STAFF", label: "Staff" },
  { value: "PUBLIC", label: "Public" },
];

function roleBadgeClass(role: GlobalRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "bg-amber-500/15 text-[var(--islamic-gold)] border-amber-500/30";
    case "MOSQUE_ADMIN":
      return "bg-primary/12 text-primary border-primary/25";
    case "STAFF":
      return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export default function PlatformUsersPage() {
  const { accessToken, user: currentUser } = useAuthStore();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | GlobalRole>("ALL");
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [bannerDraft, setBannerDraft] = useState<string | null>(null);
  const [regOpenDraft, setRegOpenDraft] = useState<boolean | null>(null);
  const [calcDraft, setCalcDraft] = useState<string | null>(null);

  const isSuperAdmin = currentUser?.role === "SUPER_ADMIN";

  const { data: globalSettings } = useQuery({
    queryKey: ["platform-global-settings"],
    queryFn: async () => {
      const res = await api.get("/settings");
      return res.data.data as {
        bannerText: string;
        registrationOpen: boolean;
        defaultCalcMethod: string;
      };
    },
    enabled: !!accessToken && isSuperAdmin,
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: {
      bannerText: string;
      registrationOpen: boolean;
      defaultCalcMethod: string;
    }) => {
      await api.patch("/settings", body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-global-settings"] });
      setNotice({ type: "ok", text: "Global platform settings saved." });
      setTimeout(() => setNotice(null), 3500);
    },
    onError: () => setNotice({ type: "err", text: "Failed to save global settings." }),
  });

  const { data: users, isLoading } = useQuery({
    queryKey: ["platform-users"],
    queryFn: async () => {
      const res = await api.get("/auth/users?limit=150");
      return res.data.data as PlatformUserItem[];
    },
    enabled: !!accessToken && isSuperAdmin,
  });

  const roleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: GlobalRole }) => {
      await api.patch(`/auth/users/${userId}/role`, { role });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-users"] });
      setNotice({ type: "ok", text: "Global user role updated and recorded in audit trail." });
      setTimeout(() => setNotice(null), 3500);
    },
    onError: (err: unknown) => {
      const msg =
        typeof err === "object" &&
        err !== null &&
        "response" in err &&
        typeof (err as { response?: { data?: { error?: { message?: string } } } }).response?.data
          ?.error?.message === "string"
          ? (err as { response: { data: { error: { message: string } } } }).response.data.error
              .message
          : "Could not update user role.";
      setNotice({ type: "err", text: msg });
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (users ?? []).filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (!q) return true;
      const fullName = `${u.firstName ?? ""} ${u.lastName ?? ""}`.toLowerCase();
      const mosques = u.mosqueLinks.map((m) => m.mosque.name.toLowerCase()).join(" ");
      return (
        u.email.toLowerCase().includes(q) ||
        fullName.includes(q) ||
        mosques.includes(q)
      );
    });
  }, [users, roleFilter, search]);

  if (!isSuperAdmin) {
    return (
      <div className="sanctuary-card rounded-3xl p-10 text-center max-w-xl mx-auto space-y-3">
        <ShieldAlert className="h-10 w-10 mx-auto text-[var(--islamic-gold)]" />
        <h1 className="text-xl font-black text-foreground">Super Admin Access Required</h1>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Platform-wide user administration is restricted to global Super Administrators. To assign
          staff to a specific mosque, open that sanctuary&apos;s <strong>Staff &amp; RBAC Access</strong>{" "}
          workspace.
        </p>
      </div>
    );
  }

  const totalCount = users?.length ?? 0;
  const verifiedCount = (users ?? []).filter((u) => u.emailVerified).length;
  const tfaCount = (users ?? []).filter((u) => u.twoFactorEnabled).length;
  const activeSessionsCount = (users ?? []).reduce((acc, u) => acc + (u._count?.sessions ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="sanctuary-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Lottie3DIcon name="security" size={56} />
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Platform Users &amp; Global RBAC
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Inspect registered accounts, 2FA security posture, active device counts, sanctuary
              assignments, and global roles.
            </p>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sanctuary-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-primary/12 text-primary flex items-center justify-center shrink-0">
            <Users size={20} />
          </div>
          <div>
            <p className="text-2xl font-black text-foreground">{totalCount}</p>
            <p className="text-xs text-muted-foreground font-semibold">Registered Users</p>
          </div>
        </div>

        <div className="sanctuary-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="text-2xl font-black text-foreground">{verifiedCount}</p>
            <p className="text-xs text-muted-foreground font-semibold">Verified Emails</p>
          </div>
        </div>

        <div className="sanctuary-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-[var(--islamic-gold)] flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <p className="text-2xl font-black text-foreground">{tfaCount}</p>
            <p className="text-xs text-muted-foreground font-semibold">2FA TOTP Enrolled</p>
          </div>
        </div>

        <div className="sanctuary-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Laptop size={20} />
          </div>
          <div>
            <p className="text-2xl font-black text-foreground">{activeSessionsCount}</p>
            <p className="text-xs text-muted-foreground font-semibold">Active Login Devices</p>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={cn(
            "rounded-xl px-4 py-2.5 text-xs font-semibold border",
            notice.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
              : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400"
          )}
        >
          {notice.text}
        </div>
      )}

      {/* Global Platform Settings (FR-12.1) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          settingsMutation.mutate({
            bannerText: bannerDraft ?? globalSettings?.bannerText ?? "",
            registrationOpen: regOpenDraft ?? globalSettings?.registrationOpen ?? true,
            defaultCalcMethod: calcDraft ?? globalSettings?.defaultCalcMethod ?? "MWL",
          });
        }}
        className="sanctuary-card rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings size={16} className="text-primary" />
            <h2 className="text-sm font-bold text-foreground">Global Platform Settings</h2>
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={settingsMutation.isPending}
            className="gap-1.5"
          >
            <Save size={13} />
            {settingsMutation.isPending ? "Saving…" : "Save Global Settings"}
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-6">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Dashboard Broadcast Banner (Optional)
            </label>
            <Input
              value={bannerDraft ?? globalSettings?.bannerText ?? ""}
              onChange={(e) => setBannerDraft(e.target.value)}
              placeholder="e.g. Ramadan 1448 AH timetables are now ready to generate"
              className="mt-1"
            />
          </div>
          <div className="md:col-span-3">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Default Calc Method
            </label>
            <select
              value={calcDraft ?? globalSettings?.defaultCalcMethod ?? "MWL"}
              onChange={(e) => setCalcDraft(e.target.value)}
              className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
            >
              <option value="MWL">MWL</option>
              <option value="ISNA">ISNA</option>
              <option value="KARACHI">KARACHI</option>
              <option value="MAKKAH">MAKKAH</option>
              <option value="EGYPT">EGYPT</option>
              <option value="UOIF">UOIF</option>
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2.5 h-11">
            <YesNoToggle
              value={regOpenDraft ?? globalSettings?.registrationOpen ?? true}
              onChange={setRegOpenDraft}
            />
            <span className="text-xs font-semibold text-foreground">Public Sign-Up Open</span>
          </div>
        </div>
      </form>

      {/* Search & Role Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {ROLE_FILTERS.map((rf) => (
            <button
              key={rf.value}
              type="button"
              onClick={() => setRoleFilter(rf.value)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer",
                roleFilter === rf.value
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              )}
            >
              {rf.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email or mosque…"
            className="pl-9 h-10 text-xs"
          />
        </div>
      </div>

      {/* User Directory */}
      <div className="sanctuary-card rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="divide-y divide-border">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-5 flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-64" />
                </div>
                <Skeleton className="h-9 w-36 rounded-xl" />
              </div>
            ))}
          </div>
        ) : !filtered.length ? (
          <div className="py-14 text-center text-sm text-muted-foreground">
            No accounts match your filter criteria.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((u) => {
              const fullName = [u.firstName, u.lastName].filter(Boolean).join(" ");
              const initials = (fullName || u.email).slice(0, 2).toUpperCase();
              const isSelf = currentUser?.id === u.id;
              return (
                <div
                  key={u.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-primary/12 text-primary font-black text-xs flex items-center justify-center shrink-0 ring-1 ring-primary/20">
                      {initials}
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-foreground truncate">
                          {fullName || u.email}
                        </span>
                        {isSelf && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-primary/12 text-primary">
                            You
                          </span>
                        )}
                        <span
                          className={cn(
                            "text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border",
                            roleBadgeClass(u.role)
                          )}
                        >
                          {u.role.replace("_", " ")}
                        </span>
                        {u.twoFactorEnabled && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                            <ShieldCheck size={10} /> 2FA
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {u.email} · Locale{" "}
                        <span className="font-mono uppercase">{u.locale || "en"}</span> ·{" "}
                        {u._count?.sessions ?? 0} active device
                        {(u._count?.sessions ?? 0) === 1 ? "" : "s"} · Joined{" "}
                        {new Date(u.createdAt).toLocaleDateString()}
                      </p>

                      {u.mosqueLinks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {u.mosqueLinks.map((ml) => (
                            <Link
                              key={`${u.id}-${ml.mosque.id}`}
                              href={`/dashboard/mosques/${ml.mosque.id}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-surface border border-border text-foreground hover:border-primary/40 hover:text-primary transition-colors"
                            >
                              <Building2 size={11} className="text-primary" />
                              {ml.mosque.name}
                              <span className="text-[10px] text-muted-foreground">
                                ({ml.role === "MOSQUE_ADMIN" ? "Admin" : "Staff"})
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                    <label
                      htmlFor={`role-${u.id}`}
                      className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                    >
                      Global Role
                    </label>
                    <select
                      id={`role-${u.id}`}
                      aria-label={`Global role for ${u.email}`}
                      value={u.role}
                      disabled={isSelf || roleMutation.isPending}
                      onChange={(e) =>
                        roleMutation.mutate({
                          userId: u.id,
                          role: e.target.value as GlobalRole,
                        })
                      }
                      className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-bold text-foreground cursor-pointer disabled:opacity-50"
                    >
                      <option value="SUPER_ADMIN">Super Admin</option>
                      <option value="MOSQUE_ADMIN">Mosque Admin</option>
                      <option value="STAFF">Staff</option>
                      <option value="PUBLIC">Public</option>
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
