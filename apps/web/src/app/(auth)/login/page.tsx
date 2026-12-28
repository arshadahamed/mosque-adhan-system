"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormData = z.infer<typeof loginSchema>;

function extractApiError(err: unknown, fallback: string): string {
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

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [verifyingMfa, setVerifyingMfa] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const completeSignIn = (
    user: { id: string; email: string; role: string },
    accessToken: string
  ) => {
    setAuth(user, accessToken);
    const from = searchParams.get("from");
    const safeFrom =
      from && from.startsWith("/") && !from.startsWith("//") && !from.startsWith("/\\")
        ? from
        : null;
    const defaultTarget =
      user.role === "SUPER_ADMIN" || user.role === "MOSQUE_ADMIN" || user.role === "STAFF"
        ? "/dashboard"
        : "/";
    router.push(safeFrom ?? defaultTarget);
  };

  const onSubmit = async (data: LoginFormData) => {
    setError("");
    try {
      const res = await api.post("/auth/login", data);
      const payload = res.data.data as
        | { requiresTwoFactor: true; mfaToken: string }
        | { accessToken: string; user: { id: string; email: string; role: string } };

      if ("requiresTwoFactor" in payload && payload.requiresTwoFactor) {
        setMfaChallenge(payload.mfaToken);
        setTotpCode("");
        return;
      }

      if ("accessToken" in payload && payload.user) {
        completeSignIn(payload.user, payload.accessToken);
      }
    } catch (err: unknown) {
      setError(extractApiError(err, "Sign in failed. Please check your credentials and try again."));
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge || totpCode.trim().length !== 6) {
      setError("Please enter the 6-digit code from your authenticator app.");
      return;
    }
    setError("");
    setVerifyingMfa(true);
    try {
      const res = await api.post("/auth/2fa/verify", {
        mfaToken: mfaChallenge,
        code: totpCode.trim(),
      });
      const { accessToken, user } = res.data.data;
      completeSignIn(user, accessToken);
    } catch (err: unknown) {
      setError(extractApiError(err, "Invalid or expired 2FA code. Please try again."));
    } finally {
      setVerifyingMfa(false);
    }
  };

  return (
    <div className="sanctuary-card rounded-3xl p-7 sm:p-10 relative overflow-hidden">
      <AnimatePresence mode="wait" initial={false}>
        {!mfaChallenge ? (
          <motion.div
            key="credentials"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            transition={{ duration: 0.22 }}
          >
            {/* Header */}
            <div className="flex items-center gap-4 mb-7">
              <Lottie3DIcon name="security" size={62} />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--islamic-gold)]">
                  Administrator Access
                </p>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                  Welcome back
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  Sign in to manage timetables, announcements, and TV displays.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              {/* Email */}
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-xs font-bold uppercase tracking-wider text-foreground">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="imam@yourmasjid.org"
                    className="pl-10"
                    {...register("email")}
                  />
                </div>
                {errors.email && (
                  <p className="text-xs font-medium text-red-500">{errors.email.message}</p>
                )}
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-bold uppercase tracking-wider text-foreground">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="login-password"
                    type={showPass ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pl-10 pr-11"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs font-medium text-red-500">{errors.password.message}</p>
                )}
              </div>

              {/* Error Alert */}
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs font-medium text-red-600 dark:text-red-400"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Authenticating…" : "Sign In to Mawaqit"}
                {!isSubmitting && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            <div className="mt-7 pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>Managing a new mosque or musalla?</span>
              <Link
                href="/register"
                className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
              >
                Create a sanctuary account
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="mfa"
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.22 }}
            className="space-y-6"
          >
            <div className="flex items-center gap-4">
              <Lottie3DIcon name="security" size={62} />
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Two-Factor Security
                </span>
                <h1 className="text-2xl font-black text-foreground">Authenticator Code</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Enter the 6-digit TOTP verification code from your authenticator app.
                </p>
              </div>
            </div>

            <form onSubmit={handleMfaSubmit} className="space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="totp-code" className="block text-xs font-bold uppercase tracking-wider text-foreground">
                  6-Digit Verification Code
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="totp-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    placeholder="000000"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="pl-10 tracking-[0.4em] font-mono text-base font-bold"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs font-medium text-red-600 dark:text-red-400"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col gap-2.5">
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={verifyingMfa || totpCode.length !== 6}
                >
                  {verifyingMfa ? "Verifying code…" : "Verify & Continue"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMfaChallenge(null);
                    setError("");
                  }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Use a different account
                </Button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
