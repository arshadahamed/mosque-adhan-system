"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";

const schema = z.object({ email: z.string().email("Please enter a valid email address") });
type FormData = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    await api.post("/auth/forgot-password", data).catch(() => null);
    setSent(true);
  };

  if (sent) {
    return (
      <div className="sanctuary-card rounded-3xl p-8 sm:p-10 text-center space-y-4">
        <div className="flex justify-center">
          <Lottie3DIcon name="lantern" size={74} />
        </div>
        <h1 className="text-2xl font-black text-foreground">Check your email</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          If an account with that address exists, we&apos;ve sent a secure password reset link.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline pt-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="sanctuary-card rounded-3xl p-7 sm:p-10 space-y-6">
      <div className="flex items-center gap-4">
        <Lottie3DIcon name="security" size={58} />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--islamic-gold)]">
            Account Recovery
          </p>
          <h1 className="text-2xl font-black text-foreground">Reset your password</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Enter your administrator email and we&apos;ll send a recovery link.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="forgot-email" className="block text-xs font-bold uppercase tracking-wider text-foreground">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="forgot-email"
              type="email"
              placeholder="you@yourmasjid.org"
              className="pl-10"
              {...register("email")}
            />
          </div>
          {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Sending recovery link…" : "Send Reset Link"}
        </Button>
      </form>

      <div className="pt-4 border-t border-border text-center">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Return to Sign In
        </Link>
      </div>
    </div>
  );
}
