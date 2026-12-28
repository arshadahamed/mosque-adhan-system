"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  KeyRound,
  Laptop,
  Lock,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";

const passwordSchema = z
  .object({
    oldPassword: z.string().min(1, "Current password required"),
    newPassword: z.string().min(8, "New password must be at least 8 characters"),
    confirm: z.string().min(1, "Confirm new password"),
  })
  .refine((d) => d.newPassword === d.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

type PasswordFormData = z.infer<typeof passwordSchema>;

interface MeProfile {
  id: string;
  email: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
  locale?: string | null;
  twoFactorEnabled?: boolean;
}

interface SessionItem {
  id: string;
  ip?: string | null;
  userAgent?: string | null;
  lastSeenAt: string;
  isCurrent: boolean;
}

function summarizeUserAgent(ua?: string | null): string {
  if (!ua) return "Web Browser Session";
  const browser = ua.includes("Edg/")
    ? "Edge"
    : ua.includes("Chrome/")
      ? "Chrome"
      : ua.includes("Firefox/")
        ? "Firefox"
        : ua.includes("Safari/")
          ? "Safari"
          : "Browser";
  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Mac OS")
      ? "macOS"
      : ua.includes("Android")
        ? "Android"
        : ua.includes("iPhone") || ua.includes("iPad")
          ? "iOS"
          : ua.includes("Linux")
            ? "Linux"
            : "Device";
  return `${browser} on ${os}`;
}

function getErrMessage(err: unknown, fallback: string): string {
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

export default function ProfilePage() {
  const { user, accessToken, clear } = useAuthStore();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState(false);

  // Profile details & GDPR export state
  const [firstNameEdit, setFirstNameEdit] = useState<string | null>(null);
  const [lastNameEdit, setLastNameEdit] = useState<string | null>(null);
  const [localeEdit, setLocaleEdit] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [showDeleteZone, setShowDeleteZone] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteErr, setDeleteErr] = useState("");

  // 2FA state
  const [setupPassword, setSetupPassword] = useState("");
  const [pending2fa, setPending2fa] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [tfaMsg, setTfaMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [tfaBusy, setTfaBusy] = useState(false);

  const { data: me } = useQuery({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const res = await api.get("/auth/me");
      return res.data.data as MeProfile;
    },
    enabled: !!accessToken,
  });

  const { data: sessions } = useQuery({
    queryKey: ["auth-sessions"],
    queryFn: async () => {
      const res = await api.get("/auth/sessions");
      return (res.data.data ?? []) as SessionItem[];
    },
    enabled: !!accessToken,
  });

  const revokeSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      await api.delete(`/auth/sessions/${sessionId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auth-sessions"] });
    },
  });

  const twoFactorActive = me?.twoFactorEnabled ?? false;
  const currentFirstName = firstNameEdit ?? me?.firstName ?? "";
  const currentLastName = lastNameEdit ?? me?.lastName ?? "";
  const currentLocale = localeEdit ?? me?.locale ?? "en";

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileBusy(true);
    setProfileMsg(null);
    try {
      await api.patch("/auth/me", {
        firstName: currentFirstName.trim() || null,
        lastName: currentLastName.trim() || null,
        locale: currentLocale,
      });
      await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
      setFirstNameEdit(null);
      setLastNameEdit(null);
      setLocaleEdit(null);
      setProfileMsg({ type: "ok", text: "Profile details updated." });
    } catch (err) {
      setProfileMsg({ type: "err", text: getErrMessage(err, "Could not update profile.") });
    } finally {
      setProfileBusy(false);
    }
  };

  const handleExportAccountData = async () => {
    setExportBusy(true);
    try {
      const res = await api.get("/auth/export");
      const blob = new Blob([JSON.stringify(res.data.data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mawaqit-account-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExportBusy(false);
    }
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
  });

  const onPasswordSubmit = async (data: PasswordFormData) => {
    setPwError("");
    setPwSuccess(false);
    try {
      await api.post("/auth/change-password", {
        oldPassword: data.oldPassword,
        newPassword: data.newPassword,
      });
      setPwSuccess(true);
      reset();
    } catch (err: unknown) {
      setPwError(getErrMessage(err, "Failed to change password."));
    }
  };

  const handleStart2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupPassword) return;
    setTfaMsg(null);
    setTfaBusy(true);
    try {
      const res = await api.post("/auth/2fa/setup", { password: setupPassword });
      setPending2fa(res.data.data as { secret: string; qrDataUrl: string });
      setSetupPassword("");
    } catch (err: unknown) {
      setTfaMsg({ type: "err", text: getErrMessage(err, "Could not start 2FA setup.") });
    } finally {
      setTfaBusy(false);
    }
  };

  const handleConfirm2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTfaMsg(null);
    setTfaBusy(true);
    try {
      await api.post("/auth/2fa/confirm", { code: totpCode });
      setPending2fa(null);
      setTotpCode("");
      setTfaMsg({ type: "ok", text: "Two-factor authentication is now enabled." });
      queryClient.invalidateQueries({ queryKey: ["auth-me"] });
    } catch (err: unknown) {
      setTfaMsg({ type: "err", text: getErrMessage(err, "Invalid 6-digit verification code.") });
    } finally {
      setTfaBusy(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTfaMsg(null);
    setTfaBusy(true);
    try {
      await api.delete("/auth/2fa", { data: { code: disableCode } });
      setDisableCode("");
      setTfaMsg({ type: "ok", text: "Two-factor authentication has been disabled." });
      queryClient.invalidateQueries({ queryKey: ["auth-me"] });
    } catch (err: unknown) {
      setTfaMsg({ type: "err", text: getErrMessage(err, "Invalid 2FA code.") });
    } finally {
      setTfaBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletePassword) return;
    setDeleteErr("");
    setDeleteBusy(true);
    try {
      await api.delete("/auth/me", { data: { password: deletePassword } });
      clear();
      router.push("/login");
    } catch (err: unknown) {
      setDeleteErr(getErrMessage(err, "Could not delete account."));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-4">
        <Lottie3DIcon name="security" size={58} />
        <div>
          <h1 className="text-2xl font-black text-foreground">Account &amp; Security</h1>
          <p className="text-sm text-muted-foreground">
            Manage your administrator profile, password, and TOTP two-factor protection.
          </p>
        </div>
      </div>

      {/* Account Overview */}
      <div className="sanctuary-card rounded-2xl p-6 space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-foreground">Administrator Identity</h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={exportBusy}
            onClick={handleExportAccountData}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            {exportBusy ? "Exporting…" : "Export Account Data (JSON)"}
          </Button>
        </div>
        <div className="flex justify-between border-b border-border pb-2.5">
          <span className="text-muted-foreground">Email</span>
          <span className="font-semibold text-foreground">{me?.email ?? user?.email}</span>
        </div>
        <div className="flex justify-between border-b border-border pb-2.5">
          <span className="text-muted-foreground">Role</span>
          <span className="rounded-full bg-primary/12 px-3 py-0.5 text-xs font-bold text-primary">
            {me?.role ?? user?.role}
          </span>
        </div>
        <div className="flex justify-between items-center border-b border-border pb-2.5">
          <span className="text-muted-foreground">Two-Factor Authentication</span>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              twoFactorActive ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
            }`}
          >
            {twoFactorActive ? (
              <>
                <ShieldCheck className="h-4 w-4" /> Enabled
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4" /> Not enabled
              </>
            )}
          </span>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                First Name
              </label>
              <Input
                value={currentFirstName}
                onChange={(e) => setFirstNameEdit(e.target.value)}
                placeholder="Mohamed"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Last Name
              </label>
              <Input
                value={currentLastName}
                onChange={(e) => setLastNameEdit(e.target.value)}
                placeholder="Rasheed"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Preferred Locale
              </label>
              <select
                value={currentLocale}
                onChange={(e) => setLocaleEdit(e.target.value)}
                className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                <option value="en">English (EN)</option>
                <option value="ar">العربية (AR)</option>
                <option value="fr">Français (FR)</option>
                <option value="de">Deutsch (DE)</option>
                <option value="tr">Türkçe (TR)</option>
                <option value="ta">தமிழ் (TA)</option>
              </select>
            </div>
          </div>

          {profileMsg && (
            <p
              className={`rounded-xl p-2.5 text-xs font-medium border ${
                profileMsg.type === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
              }`}
            >
              {profileMsg.text}
            </p>
          )}

          <Button type="submit" size="sm" disabled={profileBusy} className="gap-1.5">
            <Save className="h-3.5 w-3.5" />
            {profileBusy ? "Saving…" : "Save Profile"}
          </Button>
        </form>
      </div>

      {/* Two-Factor Authentication Card */}
      <div className="sanctuary-card rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-foreground">Authenticator App (TOTP 2FA)</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Protect your mosque configuration with a 6-digit time-based authenticator code.
          </p>
        </div>

        {tfaMsg && (
          <p
            className={`rounded-xl p-3 text-xs font-medium border ${
              tfaMsg.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
            }`}
          >
            {tfaMsg.text}
          </p>
        )}

        {twoFactorActive ? (
          <form onSubmit={handleDisable2fa} className="flex flex-col sm:flex-row gap-3">
            <Input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter 6-digit code to disable"
              value={disableCode}
              onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="sm:max-w-xs font-mono"
            />
            <Button
              type="submit"
              variant="destructive"
              disabled={tfaBusy || disableCode.length !== 6}
            >
              Disable 2FA
            </Button>
          </form>
        ) : pending2fa ? (
          <div className="space-y-4 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pending2fa.qrDataUrl}
                alt="TOTP QR code"
                className="h-36 w-36 rounded-xl bg-white p-2 border border-border"
              />
              <div className="space-y-2 text-xs">
                <p className="font-semibold text-foreground">
                  Scan with Google Authenticator, Authy, or 1Password
                </p>
                <p className="text-muted-foreground">Manual setup key:</p>
                <code className="block rounded-lg bg-card px-2.5 py-1.5 font-mono text-[11px] text-primary break-all border border-border">
                  {pending2fa.secret}
                </code>
              </div>
            </div>
            <form onSubmit={handleConfirm2fa} className="flex flex-wrap gap-2.5">
              <div className="relative flex-1 min-w-[180px]">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="pl-10 font-mono tracking-widest"
                />
              </div>
              <Button type="submit" disabled={tfaBusy || totpCode.length !== 6}>
                Verify &amp; Activate
              </Button>
              <Button type="button" variant="outline" onClick={() => setPending2fa(null)}>
                Cancel
              </Button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleStart2fa} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="password"
                placeholder="Confirm your password to enroll 2FA"
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button type="submit" variant="outline" disabled={tfaBusy || !setupPassword}>
              Set Up 2FA
            </Button>
          </form>
        )}
      </div>

      {/* Change Password */}
      <div className="sanctuary-card rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-foreground">Change Password</h2>
        <form onSubmit={handleSubmit(onPasswordSubmit)} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground">
              Current Password
            </label>
            <Input type="password" {...register("oldPassword")} />
            {errors.oldPassword && (
              <p className="text-xs text-red-500">{errors.oldPassword.message}</p>
            )}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground">
              New Password
            </label>
            <Input type="password" {...register("newPassword")} />
            {errors.newPassword && (
              <p className="text-xs text-red-500">{errors.newPassword.message}</p>
            )}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground">
              Confirm New Password
            </label>
            <Input type="password" {...register("confirm")} />
            {errors.confirm && <p className="text-xs text-red-500">{errors.confirm.message}</p>}
          </div>

          {pwError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 p-3 rounded-xl">
              {pwError}
            </p>
          )}
          {pwSuccess && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 p-3 rounded-xl">
              Password changed successfully.
            </p>
          )}

          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Updating…" : "Update Password"}
          </Button>
        </form>
      </div>

      {/* Active Devices & Login Sessions */}
      <div className="sanctuary-card rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-foreground">Active Devices &amp; Sessions</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Review signed-in browsers and revoke access from unfamiliar devices.
          </p>
        </div>

        {!sessions?.length ? (
          <p className="text-xs text-muted-foreground">No active device sessions recorded.</p>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 px-4 py-3 bg-surface/50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
                    <Laptop className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-foreground">
                        {summarizeUserAgent(s.userAgent)}
                      </span>
                      {s.isCurrent && (
                        <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          Current Device
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {s.ip ? `IP ${s.ip} · ` : ""}
                      Last active {new Date(s.lastSeenAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {!s.isCurrent && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={revokeSessionMutation.isPending}
                    onClick={() => revokeSessionMutation.mutate(s.id)}
                    className="gap-1 text-xs text-red-500 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Revoke
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* GDPR Self-Service Account Deletion */}
      <div className="sanctuary-card rounded-2xl p-6 space-y-4 border border-red-500/25">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-red-600 dark:text-red-400">
              Delete Account (GDPR Right to Erasure)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Permanently remove your login credentials, active device sessions, and personal
              preferences. Export your JSON archive first if you need a backup.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setShowDeleteZone((v) => !v);
              setDeleteErr("");
              setDeletePassword("");
            }}
            className="text-red-600 dark:text-red-400 border-red-500/30 hover:bg-red-500/10"
          >
            {showDeleteZone ? "Cancel" : "Delete My Account"}
          </Button>
        </div>

        {showDeleteZone && (
          <form
            onSubmit={handleDeleteAccount}
            className="rounded-xl border border-red-500/30 bg-red-500/8 p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-foreground">
              Enter your current password to confirm irreversible account deletion:
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <Input
                type="password"
                required
                placeholder="Current password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                className="sm:max-w-xs"
              />
              <Button
                type="submit"
                variant="destructive"
                disabled={deleteBusy || !deletePassword}
                className="gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleteBusy ? "Deleting…" : "Confirm Permanent Deletion"}
              </Button>
            </div>
            {deleteErr && (
              <p className="text-xs font-semibold text-red-600 dark:text-red-400">{deleteErr}</p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
