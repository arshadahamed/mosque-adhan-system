"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Lock } from "lucide-react";
import { api } from "@/lib/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

const schema = z
  .object({
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirm: z.string().min(1, "Please confirm your password"),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

type FormData = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    if (!token) {
      setError("Reset token missing. Please use the link from your email.");
      return;
    }
    setError("");
    try {
      await api.post("/auth/reset-password", { token, password: data.password });
      setSuccess(true);
      setTimeout(() => router.push("/login"), 2000);
    } catch (err: unknown) {
      const msg =
        typeof err === "object" &&
        err !== null &&
        "response" in err &&
        typeof (err as { response?: { data?: { error?: { message?: string } } } }).response?.data
          ?.error?.message === "string"
          ? (err as { response: { data: { error: { message: string } } } }).response.data.error
              .message
          : "Failed to reset password. The link may have expired.";
      setError(msg);
    }
  };

  if (!token) {
    return (
      <div className="sanctuary-card rounded-3xl p-8 text-center space-y-4">
        <div className="flex justify-center">
          <Lottie3DIcon name="security" size={68} />
        </div>
        <h1 className="text-xl font-black text-foreground">Invalid Recovery Link</h1>
        <p className="text-sm text-muted-foreground">
          This password reset link is missing a valid token. Please request a fresh link.
        </p>
        <Link href="/forgot-password" className={cn(buttonVariants(), "inline-flex")}>
          Request Reset Link
        </Link>
      </div>
    );
  }

  if (success) {
    return (
      <div className="sanctuary-card rounded-3xl p-8 text-center space-y-4">
        <div className="flex justify-center">
          <Lottie3DIcon name="crescent" size={72} />
        </div>
        <h1 className="text-2xl font-black text-foreground">Password Updated</h1>
        <p className="text-sm text-muted-foreground">Redirecting you to sign in…</p>
      </div>
    );
  }

  return (
    <div className="sanctuary-card rounded-3xl p-7 sm:p-10 space-y-6">
      <div className="flex items-center gap-4">
        <Lottie3DIcon name="security" size={58} />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--islamic-gold)]">
            Credential Update
          </p>
          <h1 className="text-2xl font-black text-foreground">Set new password</h1>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="new-pass" className="block text-xs font-bold uppercase tracking-wider text-foreground">
            New Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="new-pass"
              type="password"
              placeholder="Minimum 8 characters"
              className="pl-10"
              {...register("password")}
            />
          </div>
          {errors.password && <p className="text-xs text-red-500">{errors.password.message}</p>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="confirm-pass" className="block text-xs font-bold uppercase tracking-wider text-foreground">
            Confirm Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="confirm-pass"
              type="password"
              placeholder="Repeat new password"
              className="pl-10"
              {...register("confirm")}
            />
          </div>
          {errors.confirm && <p className="text-xs text-red-500">{errors.confirm.message}</p>}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Updating password…" : "Save New Password"}
        </Button>
      </form>
    </div>
  );
}
